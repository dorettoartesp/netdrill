import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Client } from '@libsql/client';
import { getDbClient } from '../src/lib/db';
import { runMigrations } from '../src/lib/migrate';
import { resetLearningStorage } from '../src/lib/learning/reset';
import { initializeLearningStorage } from '../src/lib/learning/storage';

describe('Learning storage', () => {
  let db: Client;

  beforeEach(() => {
    db = getDbClient(':memory:');
  });

  afterEach(() => db.close());

  /** Returns the names of the user tables in the test database. */
  async function tables(): Promise<string[]> {
    const result = await db.execute("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name");
    return result.rows.map(({ name }) => String(name));
  }

  /** Inserts an exercise and its dependent learning records. */
  async function populateLearning(): Promise<void> {
    await db.batch([
      "INSERT INTO learning_entities VALUES ('exercise', 'exercise', 'linux', '{}', 'start', 'start')",
      "INSERT INTO learning_entities VALUES ('lesson', 'lesson', 'linux', '{}', 'start', 'start')",
      "INSERT INTO learning_links VALUES ('lesson', 'exercise', 'includes')",
      "INSERT INTO learning_attempts (attempt_id, exercise_id, mode, state, created_at, updated_at) VALUES ('attempt', 'exercise', 'recall', '{}', 'start', 'start')",
      "INSERT INTO learning_review_events VALUES ('review', 'attempt', 'exercise', '{}', 'start')",
      "INSERT INTO learning_review_state (exercise_id, due_at, updated_at) VALUES ('exercise', 'tomorrow', 'start')",
      "INSERT INTO learning_lesson_progress VALUES ('lesson', 'started', 'start')",
    ], 'write');
  }

  const authorization = {
    expectedTarget: 'test-db',
    actualTarget: 'test-db',
    confirmation: 'RESET-NETDRILL-V2',
    allowProduction: false,
    environment: 'dev',
  };

  it('initializes alongside a populated v1 pack database and preserves content and progress', async () => {
    await runMigrations(db);
    await db.batch([
      "INSERT INTO topics VALUES ('linux', 'Linux', NULL, 'start', 'start')",
      "INSERT INTO documents VALUES ('cmd', 'command', 'linux', 'command', '{}', 'start', 'start')",
      "INSERT INTO drills VALUES ('drill', 'cmd', 'example', 'linux', 1, 'start')",
      "INSERT INTO progress (drill_id, due_date) VALUES ('drill', 'tomorrow')",
    ], 'write');

    await initializeLearningStorage(db);

    expect((await db.execute('SELECT id FROM documents')).rows[0].id).toBe('cmd');
    expect((await db.execute('SELECT due_date FROM progress')).rows[0].due_date).toBe('tomorrow');
    expect(await tables()).toContain('learning_review_events');
  });

  it('keeps attempts and review state across repeated initialization', async () => {
    await initializeLearningStorage(db);
    await populateLearning();

    await initializeLearningStorage(db);
    await runMigrations(db);

    expect((await db.execute('SELECT attempt_id FROM learning_attempts')).rows[0].attempt_id).toBe('attempt');
    expect((await db.execute('SELECT due_at FROM learning_review_state')).rows[0].due_at).toBe('tomorrow');
    expect(await tables()).toContain('progress');
  });

  it('refuses to claim an existing unversioned table with a learning name', async () => {
    await db.execute('CREATE TABLE learning_entities (id TEXT PRIMARY KEY, topic TEXT, kind TEXT)');
    await db.execute("INSERT INTO learning_entities VALUES ('keep', 'linux', 'exercise')");

    await expect(initializeLearningStorage(db)).rejects.toThrow(/unsupported/i);

    expect(await tables()).toEqual(['learning_entities']);
    expect((await db.execute('SELECT id FROM learning_entities')).rows[0].id).toBe('keep');
  });

  it('rolls back all schema writes when learning initialization fails partway', async () => {
    await db.execute('CREATE VIEW learning_review_state AS SELECT 1 AS sentinel');

    await expect(initializeLearningStorage(db)).rejects.toThrow(/initialization failed/i);

    expect(await tables()).toEqual([]);
  });

  it('refuses to reset learning names that have no recognized ownership metadata', async () => {
    await db.execute('CREATE TABLE learning_entities (sentinel TEXT)');
    await db.execute("INSERT INTO learning_entities VALUES ('keep')");

    await expect(resetLearningStorage(db, authorization)).rejects.toThrow(/unsupported/i);

    expect((await db.execute('SELECT sentinel FROM learning_entities')).rows[0].sentinel).toBe('keep');
  });

  it.each([
    { confirmation: '' },
    { confirmation: 'WRONG' },
    { expectedTarget: '' },
    { expectedTarget: 'other-db' },
    { environment: 'prd' },
    { environment: 'production' },
    { environment: 'unknown', allowProduction: true },
  ])('refuses unsafe reset authorization %j', async (override) => {
    await initializeLearningStorage(db);
    await populateLearning();

    await expect(resetLearningStorage(db, { ...authorization, ...override })).rejects.toThrow();

    expect((await db.execute('SELECT review_id FROM learning_review_events')).rows[0].review_id).toBe('review');
  });

  it('removes only owned learning tables after a confirmed production reset', async () => {
    await initializeLearningStorage(db);
    await populateLearning();
    await db.batch([
      'CREATE TABLE learning_unowned (id TEXT)',
      "INSERT INTO learning_unowned VALUES ('keep')",
      'CREATE TABLE progress (id TEXT)',
      "INSERT INTO progress VALUES ('keep')",
    ], 'write');

    await resetLearningStorage(db, { ...authorization, environment: 'prd', allowProduction: true });

    expect(await tables()).toEqual(['learning_unowned', 'progress']);
    expect((await db.execute('SELECT id FROM learning_unowned')).rows[0].id).toBe('keep');
    expect((await db.execute('SELECT id FROM progress')).rows[0].id).toBe('keep');
  });

  it('rolls back earlier drops if an owned name cannot be dropped as a table', async () => {
    await initializeLearningStorage(db);
    await populateLearning();
    await db.batch([
      'DROP TABLE learning_lesson_progress',
      'CREATE VIEW learning_lesson_progress AS SELECT 1 AS sentinel',
    ], 'write');

    await expect(resetLearningStorage(db, authorization)).rejects.toThrow();

    expect((await db.execute('SELECT review_id FROM learning_review_events')).rows[0].review_id).toBe('review');
    expect((await db.execute('SELECT due_at FROM learning_review_state')).rows[0].due_at).toBe('tomorrow');
  });

  it('checks foreign keys after obtaining the reset write lock', async () => {
    await initializeLearningStorage(db);
    await populateLearning();

    const write = db.batch.bind(db);
    const betweenCheckAndWrite = vi.spyOn(db, 'batch').mockImplementationOnce(async (statements, mode) => {
      await write([
        'CREATE TABLE sentinel (id TEXT REFERENCES learning_entities(id) ON DELETE CASCADE)',
        "INSERT INTO sentinel VALUES ('exercise')",
      ], 'write');
      return write(statements, mode);
    });

    try {
      await expect(resetLearningStorage(db, authorization)).rejects.toThrow(/foreign key/i);
      expect((await db.execute('SELECT id FROM sentinel')).rows[0].id).toBe('exercise');
    } finally {
      betweenCheckAndWrite.mockRestore();
    }
  });

  it('refuses a reset that would cascade into a table outside its allowlist', async () => {
    await initializeLearningStorage(db);
    await populateLearning();
    await db.batch([
      'CREATE TABLE sentinel (id TEXT REFERENCES learning_entities(id) ON DELETE CASCADE)',
      "INSERT INTO sentinel VALUES ('exercise')",
    ], 'write');

    await expect(resetLearningStorage(db, authorization)).rejects.toThrow(/foreign key/i);

    expect((await db.execute('SELECT id FROM sentinel')).rows[0].id).toBe('exercise');
    expect((await db.execute({
      sql: 'SELECT id FROM learning_entities WHERE id = ?',
      args: ['exercise'],
    })).rows).toHaveLength(1);
  });
});

describe('Learning reset CLI', () => {
  it('requires production authorization for a remote URL even with a local label', () => {
    const url = 'libsql://disposable-example.turso.io';
    const refused = spawnSync(process.execPath, [
      '--import', 'tsx', 'scripts/reset-learning.ts', '--target', 'disposable-example.turso.io',
      '--confirm', 'RESET-NETDRILL-V2',
    ], { encoding: 'utf8', env: { ...process.env, ENVIRONMENT: 'local', TURSO_DATABASE_URL: url } });

    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain('--allow-production');
    expect(refused.stderr).not.toContain(url);
  });

  it('checks the configured file identity before resetting a disposable database', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'netdrill-reset-test-'));
    const target = `file:${realpathSync(directory)}/test.db`;
    const db = getDbClient(target);
    try {
      await initializeLearningStorage(db);
      const run = (expected: string) => spawnSync(process.execPath, [
        '--import', 'tsx', 'scripts/reset-learning.ts', '--target', expected,
        '--confirm', 'RESET-NETDRILL-V2',
      ], { encoding: 'utf8', env: { ...process.env, ENVIRONMENT: 'dev', TURSO_DATABASE_URL: target, TURSO_AUTH_TOKEN: '' } });

      const refused = run(`file:${directory}/different.db`);
      expect(refused.status).toBe(1);
      expect(refused.stderr).toMatch(/target/i);
      expect(refused.stderr).not.toContain(directory);
      expect((await db.execute('SELECT value FROM learning_schema_meta')).rows).toHaveLength(1);

      const confirmed = run(target);
      expect(confirmed.status).toBe(0);
      expect((await db.execute("SELECT 1 FROM sqlite_schema WHERE name = 'learning_schema_meta'")).rows).toHaveLength(0);
    } finally {
      db.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
