import type { Client } from '@libsql/client';
import { LEARNING_SCHEMA_VERSION, LEARNING_TABLES } from './learning/storage';

/** Current schema version stored in `schema_meta` under the key `version`. */
export const SCHEMA_VERSION = '2';

/**
 * DDL of schema v2 (command-centric content documents).
 * `REFERENCES` clauses document relationships only: the importer deletes dependents explicitly
 * because foreign-key enforcement is not guaranteed per request on Turso over HTTP.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS main.schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS main.topics (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS main.documents (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('command', 'procedure')),
  topic_slug TEXT NOT NULL REFERENCES topics(slug),
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS main.document_links (
  from_id TEXT NOT NULL REFERENCES documents(id),
  to_id TEXT NOT NULL,
  relation TEXT NOT NULL CHECK (relation IN ('uses', 'related')),
  PRIMARY KEY (from_id, to_id, relation)
);
CREATE TABLE IF NOT EXISTS main.drills (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id),
  kind TEXT NOT NULL CHECK (kind IN ('example', 'procedure')),
  topic_slug TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS main.progress (
  drill_id TEXT PRIMARY KEY REFERENCES drills(id),
  repetitions INTEGER NOT NULL DEFAULT 0,
  interval_days INTEGER NOT NULL DEFAULT 0,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  due_date TEXT NOT NULL,
  total_drilled_count INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at TEXT,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  needs_review INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS main.idx_documents_topic ON documents(topic_slug, kind);
CREATE INDEX IF NOT EXISTS main.idx_document_links_to ON document_links(to_id);
CREATE INDEX IF NOT EXISTS main.idx_drills_topic ON drills(topic_slug);
CREATE INDEX IF NOT EXISTS main.idx_drills_document ON drills(document_id);
CREATE INDEX IF NOT EXISTS main.idx_progress_due ON progress(due_date);
`;

const USER_OBJECTS = `SELECT lower(name) AS name, type FROM main.sqlite_schema
  WHERE type IN ('table', 'view') AND substr(name, 1, 7) != 'sqlite_'`;
const LEGACY_GUARD = 'netdrill_legacy_install_guard';

/**
 * Checks for a supported command-centric schema marker without writing to the database.
 *
 * @param db - The libSQL client to inspect.
 * @returns Whether the current command-centric schema version is installed.
 */
async function hasCurrentSchema(db: Client): Promise<boolean> {
  const columns = await db.execute("PRAGMA main.table_info('schema_meta')");
  const names = new Set(columns.rows.map(({ name }) => name));
  if (!names.has('key') || !names.has('value')) return false;

  const result = await db.execute("SELECT value FROM main.schema_meta WHERE key = 'version'");
  return result.rows[0]?.value === SCHEMA_VERSION;
}

/** Refusal raised by command-centric startup when the selected legacy schema is incompatible. */
export class LegacySchemaRefusal extends Error {
  constructor() {
    super('The existing schema is unsupported. Select a fresh database or retain the compatible application version.');
  }
}

/**
 * Initializes the command-centric pack schema on a fresh database. Learning storage can coexist.
 *
 * @param db - The libSQL client for the command-centric database.
 * @throws If an existing schema cannot be identified as the current version or the writes fail.
 */
export async function runMigrations(db: Client): Promise<void> {
  await initializeCommandSchema(db, true);
}

/**
 * Inspects and initializes legacy storage, allowing one retry for a concurrent bootstrap.
 *
 * @param db - The libSQL client for the command-centric database.
 * @param retry - Whether a concurrent schema change can trigger another inspection.
 */
async function initializeCommandSchema(db: Client, retry: boolean): Promise<void> {
  const schema = await db.execute(USER_OBJECTS);
  const current = schema.rows.some(({ name, type }) => name === 'schema_meta' && type === 'table');
  if (current && await hasCurrentSchema(db)) return;

  const learningTables = new Set<string>(LEARNING_TABLES);
  if (schema.rows.some(({ name, type }) => type !== 'table' || !learningTables.has(String(name)))) {
    throw new LegacySchemaRefusal();
  }

  const learningExists = schema.rows.length > 0;
  if (learningExists && !schema.rows.some(({ name }) => name === 'learning_schema_meta')) {
    throw new LegacySchemaRefusal();
  }

  const parameters = LEARNING_TABLES.map(() => '?').join(', ');
  const guardedObjects = `${USER_OBJECTS} AND name != '${LEGACY_GUARD}'`;
  const checkSource = learningExists
    ? {
        sql: `INSERT INTO main.${LEGACY_GUARD}
          SELECT NOT EXISTS(
            SELECT 1 FROM (${guardedObjects}) WHERE type <> 'table' OR name NOT IN (${parameters})
          ) AND EXISTS(SELECT 1 FROM main.learning_schema_meta WHERE key = 'version' AND value = ?)`,
        args: [...LEARNING_TABLES, LEARNING_SCHEMA_VERSION],
      }
    : `INSERT INTO main.${LEGACY_GUARD} SELECT NOT EXISTS(${guardedObjects})`;

  const ddl = SCHEMA_SQL.split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);
  try {
    await db.batch([
      `CREATE TABLE main.${LEGACY_GUARD} (
        allowed INTEGER CONSTRAINT legacy_install_source CHECK (allowed = 1)
      )`,
      checkSource,
      ...ddl,
      {
        sql: "INSERT INTO main.schema_meta (key, value) VALUES ('version', ?)",
        args: [SCHEMA_VERSION],
      },
      `DROP TABLE main.${LEGACY_GUARD}`,
    ], 'write');
  } catch (error) {
    if (await hasCurrentSchema(db)) return;
    if (error instanceof Error && error.message.includes('legacy_install_source')) {
      if (retry) return initializeCommandSchema(db, false);
      throw new LegacySchemaRefusal();
    }
    throw error;
  }
}
