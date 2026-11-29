import { describe, it, expect, vi } from 'vitest';
import { getDbClient } from '../src/lib/db';
import { runMigrations, SCHEMA_VERSION } from '../src/lib/migrate';
import { initializeLearningStorage } from '../src/lib/learning/storage';

async function tableNames(db: ReturnType<typeof getDbClient>): Promise<string[]> {
  const rs = await db.execute("SELECT name FROM sqlite_master WHERE type='table';");
  return rs.rows.map((r) => String(r.name));
}

describe('Schema v2 migration', () => {
  it('creates v2 tables', async () => {
    const db = getDbClient(':memory:');
    await runMigrations(db);
    const names = await tableNames(db);
    for (const t of ['schema_meta', 'topics', 'documents', 'document_links', 'drills', 'progress']) {
      expect(names).toContain(t);
    }
    const meta = await db.execute("SELECT value FROM schema_meta WHERE key = 'version';");
    expect(SCHEMA_VERSION).toBe('2');
    expect(meta.rows[0].value).toBe('2');
  });

  it('refuses a legacy schema without metadata and preserves its records', async () => {
    const db = getDbClient(':memory:');
    await db.execute('CREATE TABLE topics (id TEXT PRIMARY KEY, slug TEXT, title TEXT);');
    await db.execute("INSERT INTO topics VALUES ('t1', 'linux', 'Linux');");
    await db.execute('CREATE TABLE modules (id TEXT PRIMARY KEY);');
    await db.execute('CREATE TABLE items (id TEXT PRIMARY KEY);');
    await db.execute('CREATE TABLE user_progress (id TEXT PRIMARY KEY);');
    await db.execute('CREATE TABLE man_pages (command TEXT PRIMARY KEY);');

    await expect(runMigrations(db)).rejects.toThrow(/existing schema/i);

    const names = await tableNames(db);
    for (const legacy of ['modules', 'items', 'user_progress', 'man_pages']) {
      expect(names).toContain(legacy);
    }
    expect((await db.execute('SELECT title FROM topics')).rows[0].title).toBe('Linux');
    expect(names).not.toContain('schema_meta');
  });

  it.each(['1', '24', null])('refuses the existing schema with version %s', async (version) => {
    const db = getDbClient(':memory:');
    await db.batch([
      'CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      'CREATE TABLE topics (id TEXT PRIMARY KEY)',
      "INSERT INTO topics VALUES ('keep')",
    ]);
    if (version !== null) {
      await db.execute({ sql: 'INSERT INTO schema_meta VALUES (?, ?)', args: ['version', version] });
    }

    await expect(runMigrations(db)).rejects.toThrow(/existing schema/i);
    expect((await db.execute('SELECT id FROM topics')).rows[0].id).toBe('keep');
  });

  it('refuses an unversioned database with a table named like learning storage', async () => {
    const db = getDbClient(':memory:');
    await db.execute('CREATE TABLE learning_entities (sentinel TEXT)');
    await db.execute("INSERT INTO learning_entities VALUES ('keep')");

    await expect(runMigrations(db)).rejects.toThrow(/existing schema/i);
    expect((await db.execute('SELECT sentinel FROM learning_entities')).rows[0].sentinel).toBe('keep');
    expect(await tableNames(db)).toEqual(['learning_entities']);
  });

  it('rechecks the schema when learning initialization commits before legacy bootstrap', async () => {
    const db = getDbClient(':memory:');
    const batch = db.batch.bind(db);
    vi.spyOn(db, 'batch').mockImplementationOnce(async (statements, mode) => {
      await initializeLearningStorage(db);
      return batch(statements, mode);
    });

    await runMigrations(db);

    expect(await tableNames(db)).toContain('learning_entities');
    expect(await tableNames(db)).toContain('documents');
  });

  it('is idempotent on v2', async () => {
    const db = getDbClient(':memory:');
    await runMigrations(db);
    await db.execute("INSERT INTO topics (slug, title, created_at, updated_at) VALUES ('linux', 'Linux', 'x', 'x');");
    await runMigrations(db);
    const rows = await db.execute('SELECT COUNT(*) AS n FROM topics;');
    expect(Number(rows.rows[0].n)).toBe(1);
  });
});
