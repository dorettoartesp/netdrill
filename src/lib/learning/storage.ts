import type { Client, InStatement, Transaction } from '@libsql/client';

/** Version of the learning storage, independent of the legacy pack database. */
export const LEARNING_SCHEMA_VERSION = '1';

/** Tables owned by learning storage, ordered from dependents to parents. */
export const LEARNING_TABLES = [
  'learning_review_events',
  'learning_review_state',
  'learning_lesson_progress',
  'learning_attempts',
  'learning_links',
  'learning_entities',
  'learning_schema_meta',
] as const;

const LEARNING_SCHEMA = [
  `CREATE TABLE main.learning_schema_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE main.learning_entities (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    topic TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE main.learning_links (
    from_id TEXT NOT NULL REFERENCES learning_entities(id),
    to_id TEXT NOT NULL REFERENCES learning_entities(id),
    relation TEXT NOT NULL,
    PRIMARY KEY (from_id, to_id, relation)
  )`,
  `CREATE TABLE main.learning_attempts (
    attempt_id TEXT PRIMARY KEY NOT NULL,
    exercise_id TEXT NOT NULL REFERENCES learning_entities(id),
    mode TEXT NOT NULL,
    state TEXT NOT NULL,
    evidence TEXT,
    version INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT
  )`,
  `CREATE TABLE main.learning_review_events (
    review_id TEXT PRIMARY KEY NOT NULL,
    attempt_id TEXT NOT NULL UNIQUE REFERENCES learning_attempts(attempt_id),
    exercise_id TEXT NOT NULL REFERENCES learning_entities(id),
    outcome TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE main.learning_review_state (
    exercise_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_entities(id),
    repetitions INTEGER NOT NULL DEFAULT 0,
    interval_days INTEGER NOT NULL DEFAULT 0,
    ease_factor REAL NOT NULL DEFAULT 2.5,
    due_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE main.learning_lesson_progress (
    lesson_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_entities(id),
    status TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  'CREATE INDEX main.idx_learning_entities_topic_kind ON learning_entities(topic, kind)',
  'CREATE INDEX main.idx_learning_links_to ON learning_links(to_id)',
  'CREATE INDEX main.idx_learning_attempts_exercise ON learning_attempts(exercise_id)',
  'CREATE INDEX main.idx_learning_review_events_exercise ON learning_review_events(exercise_id)',
  'CREATE INDEX main.idx_learning_review_state_due ON learning_review_state(due_at)',
];

const INITIALIZE_LEARNING_STATEMENTS: InStatement[] = [
  ...LEARNING_SCHEMA,
  {
    sql: "INSERT INTO main.learning_schema_meta (key, value) VALUES ('version', ?)",
    args: [LEARNING_SCHEMA_VERSION],
  },
];

/** Initializes an absent learning schema within the caller's write transaction. */
export async function createLearningStorage(transaction: Transaction): Promise<void> {
  await transaction.batch(INITIALIZE_LEARNING_STATEMENTS);
}

/** Returns the visible learning schema version, or null when its metadata table is absent. */
export async function readLearningSchemaVersion(db: Pick<Transaction, 'execute'>): Promise<string | null> {
  const metadata = await db.execute(
    "SELECT 1 FROM main.sqlite_schema WHERE type = 'table' AND name = 'learning_schema_meta' COLLATE NOCASE",
  );
  if (metadata.rows.length === 0) return null;

  const result = await db.execute("SELECT value FROM main.learning_schema_meta WHERE key = 'version'");
  return String(result.rows[0]?.value ?? '');
}

/**
 * Initializes learning storage atomically alongside any legacy application tables.
 *
 * @param db - The libSQL database that will store learning entities and history.
 * @throws If the database contains an unsupported learning schema or the write cannot commit.
 */
export async function initializeLearningStorage(db: Client): Promise<void> {
  const version = await readLearningSchemaVersion(db);
  if (version === LEARNING_SCHEMA_VERSION) return;
  if (version !== null) throw new Error('The existing learning schema version is unsupported.');

  try {
    await db.batch(INITIALIZE_LEARNING_STATEMENTS, 'write');
  } catch (error) {
    // An initializer that committed first owns the schema. Unversioned names are never adopted.
    if (await readLearningSchemaVersion(db) === LEARNING_SCHEMA_VERSION) return;
    throw new Error('The existing learning schema is unsupported or initialization failed.', { cause: error });
  }
}
