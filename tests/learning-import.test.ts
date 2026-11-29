import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Client } from '@libsql/client';
import { getDbClient } from '../src/lib/db';
import { exportLearningPack, importLearningPack } from '../src/lib/learning/import';
import { getLearningEntity, listLearningEntities, searchReference } from '../src/lib/learning/catalog';
import { initializeLearningStorage } from '../src/lib/learning/storage';
import { parseLearningPack } from '../src/lib/learning/content';
import { learningPackFixture } from './fixtures/learning';

let directory: string;
let db: Client;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'netdrill-learning-'));
  db = getDbClient(`file:${join(directory, 'catalog.db')}`);
});

afterEach(() => {
  db.close();
  rmSync(directory, { recursive: true, force: true });
});

/** Imports content with writes enabled. */
const apply = (raw: unknown) => importLearningPack(db, raw, { dryRun: false });

/** Creates learner records so updates can be tested with progress present. */
async function addHistory() {
  await db.batch([
    "INSERT INTO learning_attempts (attempt_id, exercise_id, mode, state, created_at, updated_at) VALUES ('attempt', 'linux.recall-listeners', 'recall', '{}', 'then', 'then')",
    "INSERT INTO learning_review_events VALUES ('review', 'attempt', 'linux.recall-listeners', '{}', 'then')",
    "INSERT INTO learning_review_state (exercise_id, due_at, updated_at) VALUES ('linux.recall-listeners', 'tomorrow', 'then')",
    "INSERT INTO learning_lesson_progress VALUES ('linux.socket-inspection', 'started', 'then')",
  ], 'write');
}

it('previews a pack without initializing fresh storage', async () => {
  expect(await importLearningPack(db, learningPackFixture(), { dryRun: true })).toMatchObject({
    ok: true, dryRun: true, summary: { created: 9, updated: 0, unchanged: 0 },
    warnings: [{ code: 'example-count' }, { code: 'undocumented-token' }],
  });
  expect((await db.execute("SELECT name FROM sqlite_schema WHERE name LIKE 'learning_%'")).rows).toEqual([]);
});

it('commits all records and typed links, and preserves history and timestamps on repeat', async () => {
  const fixture = learningPackFixture();
  expect(await apply(fixture)).toMatchObject({ ok: true, summary: { created: 9 } });
  expect((await db.execute("SELECT to_id FROM learning_links WHERE from_id = 'linux.socket-inspection' AND to_id = 'linux.inspect-local-listeners'")).rows).toHaveLength(1);
  await addHistory();
  await db.execute("UPDATE learning_entities SET updated_at = 'baseline'");

  expect(await apply(fixture)).toMatchObject({ ok: true, summary: { created: 0, updated: 0, unchanged: 9 } });
  expect(await listLearningEntities(db, {})).toHaveLength(9);
  expect((await db.execute('SELECT DISTINCT updated_at FROM learning_entities')).rows).toEqual([{ updated_at: 'baseline' }]);
  expect((await db.execute('SELECT attempt_id FROM learning_attempts')).rows[0].attempt_id).toBe('attempt');
  expect((await db.execute('SELECT review_id FROM learning_review_events')).rows[0].review_id).toBe('review');
  expect((await db.execute('SELECT due_at FROM learning_review_state')).rows[0].due_at).toBe('tomorrow');
  expect((await db.execute('SELECT status FROM learning_lesson_progress')).rows[0].status).toBe('started');
});

it('validates existing references across packs and keeps omitted records', async () => {
  const fixture = learningPackFixture();
  await apply(fixture);
  const source = { ...fixture.sources[0], id: 'other.manual' };
  expect(await apply({ format: fixture.format, topic: { slug: 'other', title: 'Other' }, sources: [source] })).toMatchObject({ ok: true });
  const concept = { ...fixture.concepts[0], sourceIds: ['other.manual'] };
  expect(await apply({ format: fixture.format, topic: fixture.topic, concepts: [concept] })).toMatchObject({
    ok: true, summary: { created: 0, updated: 1, unchanged: 1 },
  });
  expect(await listLearningEntities(db, { topic: 'linux' })).toHaveLength(9);
  expect(await getLearningEntity(db, concept.id)).toMatchObject({ body: concept });
  expect((await db.execute("SELECT to_id FROM learning_links WHERE from_id = 'linux.socket'")).rows).toEqual([{ to_id: 'other.manual' }]);
});

it('rejects changes that invalidate inbound references and IDs that change kind', async () => {
  const fixture = learningPackFixture();
  await apply(fixture);
  const prior = await exportLearningPack(db, 'linux');
  const pack = { format: fixture.format, topic: fixture.topic };
  for (const dryRun of [true, false]) {
    expect(await importLearningPack(db, {
      ...pack, commands: [{ ...fixture.commands[0], examples: [] }],
    }, { dryRun })).toMatchObject({
      ok: false, issues: [{ code: 'unknown-reference', path: 'catalog[linux.socket-inspection].sections[2].exampleId' }],
    });
  }
  expect(await apply({ ...pack, concepts: [{ ...fixture.concepts[0], id: 'linux.ss' }] })).toMatchObject({
    ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'identity-conflict' })]),
  });
  expect(await exportLearningPack(db, 'linux')).toEqual(prior);
});

it('rolls back all changes when a link write fails mid-transaction', async () => {
  await initializeLearningStorage(db);
  await db.execute("CREATE TRIGGER stop_link BEFORE INSERT ON learning_links BEGIN SELECT RAISE(ABORT, 'private failure'); END");
  expect(await apply(learningPackFixture())).toMatchObject({ ok: false, issues: [{ code: 'storage-failure' }] });
  expect(await listLearningEntities(db, {})).toEqual([]);
});

it('orders lesson positions deterministically and round-trips content without learner state', async () => {
  const fixture = learningPackFixture();
  const lesson = fixture.lessons[0];
  fixture.lessons.push({ ...lesson, id: 'linux.first', position: 2 }, { ...lesson, id: 'linux.earliest', position: 1 });
  lesson.position = 3;
  await apply(fixture);
  await addHistory();
  const ids = ['linux.earliest', 'linux.first', 'linux.socket-inspection'];
  expect((await listLearningEntities(db, { topic: 'linux', kind: 'lesson' })).map(({ id }) => id)).toEqual(ids);
  const pack = await exportLearningPack(db, 'linux');
  expect(pack.lessons.map(({ id }) => id)).toEqual(ids);
  expect(parseLearningPack(pack)).toEqual({ ok: true, pack });
  const other = getDbClient(`file:${join(directory, 'other.db')}`);
  try {
    expect(await importLearningPack(other, pack, { dryRun: false })).toMatchObject({ ok: true });
    expect(await exportLearningPack(other, 'linux')).toEqual(pack);
    expect((await other.execute('SELECT attempt_id FROM learning_attempts')).rows).toEqual([]);
  } finally {
    other.close();
  }
});

it('protects attempted exercise semantics but allows editorial changes and a new exercise ID', async () => {
  const fixture = learningPackFixture();
  await apply(fixture);
  await addHistory();
  const base = fixture.exercises[0];
  const pack = { format: fixture.format, topic: fixture.topic };
  for (const changed of [
    { ...base, answer: { ...base.answer, canonical: 'ss -l' } },
    { ...base, prompt: 'List UDP listening sockets.' },
    { ...base, hints: ['The command is ss -lt.'] },
  ]) {
    expect(await apply({ ...pack, exercises: [changed] })).toMatchObject({
      ok: false, issues: [{ code: 'assessment-conflict', path: 'exercises[0].id' }],
    });
  }
  expect(await apply({ ...pack, exercises: [{ ...base, explanation: 'Expanded explanation.', estimatedMinutes: 3 }] })).toMatchObject({ ok: true });
  expect(await apply({ ...pack, exercises: [{ ...base, id: 'linux.recall-listeners-next', prompt: 'Inspect the local host.' }] })).toMatchObject({ ok: true });
  expect((await listLearningEntities(db, { kind: 'exercise' })).map(({ id }) => id)).toEqual([
    'linux.recall-listeners', 'linux.recall-listeners-next',
  ]);
});

it('searches reference content case-insensitively and excludes curriculum and answers', async () => {
  const fixture = learningPackFixture();
  fixture.exercises[0].prompt = 'Exclusive assessment prompt.';
  await apply(fixture);
  expect((await searchReference(db, '  SOCKETS  ')).map(({ id }) => id)).toEqual(['linux.ss', 'linux.socket', 'linux.inspect-local-listeners']);
  expect((await searchReference(db, 'Sport = :8080')).map(({ id }) => id)).toEqual(['linux.ss']);
  expect(await searchReference(db, 'Exclusive assessment prompt.')).toEqual([]);
  expect(await searchReference(db, '%')).toEqual([]);
  expect(await searchReference(db, ' ')).toEqual([]);
  expect(await getLearningEntity(db, 'linux.missing')).toBeNull();
  await expect(exportLearningPack(db, 'missing')).rejects.toThrow(/topic/i);
});

it('allows rewritten scenario feedback but protects observations and recorded success', async () => {
  const fixture = learningPackFixture();
  const { id, prompt, competencyIds, difficulty, hints, explanation } = fixture.exercises[0];
  const step = {
    id: 'inspect', prompt: 'Which address is the service bound to?',
    observation: 'LISTEN 127.0.0.1:8080',
    answer: { canonical: '127.0.0.1', normalization: 'trim' },
    onCorrect: { type: 'complete', success: true, feedback: 'The address is on loopback.' },
    onIncorrect: { type: 'complete', success: false, feedback: 'Read the local address.' },
  };
  const scenario = { id, prompt, competencyIds, difficulty, hints, explanation, type: 'troubleshooting' };
  const pack = { format: fixture.format, topic: fixture.topic };
  const update = (next: typeof step) => apply({ ...pack, exercises: [{ ...scenario, steps: [next] }] });
  expect(await apply({ ...fixture, exercises: [{ ...scenario, steps: [step] }] })).toMatchObject({ ok: true });
  await addHistory();
  expect(await update({ ...step, onCorrect: { ...step.onCorrect, feedback: 'The service binds to loopback.' } })).toMatchObject({ ok: true });
  for (const changed of [
    { ...step, observation: 'LISTEN 0.0.0.0:8080' },
    { ...step, onCorrect: { ...step.onCorrect, success: false } },
  ]) {
    expect(await update(changed)).toMatchObject({ ok: false, issues: [{ code: 'assessment-conflict' }] });
  }
});

it('refuses to read or change an unsupported learning schema version', async () => {
  await initializeLearningStorage(db);
  await db.execute("UPDATE learning_schema_meta SET value = 'unsupported' WHERE key = 'version'");
  expect(await apply(learningPackFixture())).toMatchObject({ ok: false, issues: [{ code: 'storage-failure' }] });
  await expect(exportLearningPack(db, 'linux')).rejects.toThrow(/schema version/i);
  expect(await listLearningEntities(db, {})).toEqual([]);
});

it('preserves an existing private-memory catalog when previewing and refusing a transactional write', async () => {
  const memory = getDbClient(':memory:');
  try {
    await initializeLearningStorage(memory);
    await memory.execute("INSERT INTO learning_entities VALUES ('sentinel', 'topic', 'sentinel', '{}', 'then', 'then')");
    const fixture = learningPackFixture();

    expect(await importLearningPack(memory, fixture, { dryRun: true })).toMatchObject({ ok: true });
    expect(await importLearningPack(memory, fixture, { dryRun: false })).toMatchObject({
      ok: false, issues: [{ code: 'storage-failure' }],
    });
    await expect(exportLearningPack(memory, 'missing')).rejects.toThrow(/requested topic/i);
    expect((await getLearningEntity(memory, 'sentinel'))?.id).toBe('sentinel');
  } finally {
    memory.close();
  }
});

it('preserves attempt history when equivalent alternatives are reordered or deduplicated', async () => {
  const fixture = learningPackFixture();
  const exercise = fixture.exercises[0];
  exercise.answer.alternatives.push('ss --listening --tcp');
  expect(await apply(fixture)).toMatchObject({ ok: true });
  await addHistory();

  exercise.answer.alternatives.reverse().push(exercise.answer.alternatives[0]);
  expect(await apply(fixture)).toMatchObject({ ok: true, summary: { updated: 1 } });
  expect((await db.execute('SELECT attempt_id FROM learning_attempts')).rows[0].attempt_id).toBe('attempt');
});
