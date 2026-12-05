import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Client } from '@libsql/client';
import pilot from '../content/v2/linux-networking.json';
import { getDbClient } from '@/lib/db';
import { importLearningPack } from '@/lib/learning/import';
import { applyAttemptAction, getAttempt, startAttempt } from '@/lib/learning/attempts';
import { learningPackFixture } from './fixtures/learning';

let db: Client;
let directory: string;
const exerciseId = 'linux.recall-listeners';
const now = new Date('2026-11-29T12:00:00Z');

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'netdrill-attempt-'));
  db = getDbClient(`file:${join(directory, 'test.db')}`);
  expect((await importLearningPack(db, learningPackFixture(), { dryRun: false })).ok).toBe(true);
});
afterEach(() => {
  db.close();
  rmSync(directory, { recursive: true, force: true });
});

it('projects a blind attempt, saves progress and returns the original result for a retry', async () => {
  const initial = await startAttempt(db, { exerciseId, mode: 'review', now });
  expect(JSON.stringify(initial)).not.toContain('ss -lt');
  const input = { attemptId: initial.id, expectedVersion: 0, actionId: 'a', now, action: { type: 'submit', response: { type: 'text', text: 'ss -l -t  ' } } } as const;
  const result = await applyAttemptAction(db, input);
  expect(result).toMatchObject({ completed: true, version: 1 });
  expect(await applyAttemptAction(db, input)).toEqual(result);
  await expect(applyAttemptAction(db, { ...input, actionId: 'b' })).rejects.toMatchObject({ status: 409 });
  expect(await getAttempt(db, initial.id)).toEqual(result);
  expect((await db.execute('SELECT * FROM learning_review_events')).rows).toHaveLength(1);
  expect((await db.execute('SELECT due_at FROM learning_review_state')).rows[0]?.due_at).toBe('2026-11-30T12:00:00.000Z');
});

it('persists a reveal without changing the schedule for voluntary practice', async () => {
  const initial = await startAttempt(db, { exerciseId, mode: 'practice', now });
  const result = await applyAttemptAction(db, { attemptId: initial.id, expectedVersion: 0, actionId: 'reveal', now, action: { type: 'reveal' } });
  expect(result).toMatchObject({ completed: true, revealed: ' ss -lt\n' });
  expect(await getAttempt(db, initial.id)).toEqual(result);
  expect((await db.execute('SELECT * FROM learning_review_state')).rows).toEqual([]);
});

it('rejects a stale parallel review even after the next cycle becomes due', async () => {
  const first = await startAttempt(db, { exerciseId, mode: 'review', now });
  const parallel = await startAttempt(db, { exerciseId, mode: 'review', now });
  const action = { type: 'submit', response: { type: 'text', text: 'ss -l -t  ' } } as const;
  await applyAttemptAction(db, { attemptId: first.id, expectedVersion: 0, actionId: 'first', action, now });
  await expect(applyAttemptAction(db, {
    attemptId: parallel.id, expectedVersion: 0, actionId: 'late', action, now: new Date('2026-12-01T12:00:00Z'),
  })).rejects.toMatchObject({ status: 409 });
  expect((await getAttempt(db, parallel.id)).version).toBe(0);
});

it('rolls back the attempt if saving a review fails, and accepts the same action on retry', async () => {
  const initial = await startAttempt(db, { exerciseId, mode: 'review', now });
  const input = { attemptId: initial.id, expectedVersion: 0, actionId: 'retry', now, action: { type: 'reveal' } } as const;
  await db.execute("CREATE TRIGGER refuse_test_review BEFORE INSERT ON learning_review_events BEGIN SELECT RAISE(ABORT, 'Test write failure'); END");
  await expect(applyAttemptAction(db, input)).rejects.toThrow();
  expect(await getAttempt(db, initial.id)).toEqual(initial);
  await db.execute('DROP TRIGGER refuse_test_review');
  expect(await applyAttemptAction(db, input)).toMatchObject({ version: 1, completed: true, revealed: ' ss -lt\n' });
  expect(JSON.parse(String((await db.execute('SELECT outcome FROM learning_review_events')).rows[0].outcome))).toMatchObject({ grade: 2 });
});

it('rejects unknown exercise IDs and preserves progress when an action version is stale', async () => {
  await expect(startAttempt(db, { exerciseId: 'linux.missing', mode: 'practice', now })).rejects.toMatchObject({ status: 404 });
  const initial = await startAttempt(db, { exerciseId, mode: 'review', now });
  const submit = { type: 'submit', response: { type: 'text', text: 'incorrect' } } as const;
  const next = await applyAttemptAction(db, { attemptId: initial.id, expectedVersion: 0, actionId: 'answer', action: submit, now });
  expect(next.completed).toBe(false);
  await expect(applyAttemptAction(db, { attemptId: initial.id, expectedVersion: 0, actionId: 'stale', action: submit, now })).rejects.toMatchObject({ status: 409 });
  expect(await getAttempt(db, initial.id)).toEqual(next);
});

it('retains old receipts and caps a hinted recall even when the final answer is correct', async () => {
  const initial = await startAttempt(db, { exerciseId, mode: 'review', now });
  const mutable = { attemptId: initial.id, now };
  const hintAction = { ...mutable, expectedVersion: 0, actionId: 'hint', action: { type: 'hint' } } as const;
  const hinted = await applyAttemptAction(db, hintAction);
  expect(hinted.hint).toBe('Select only listeners.');
  await expect(applyAttemptAction(db, { ...hintAction, expectedVersion: 1, actionId: 'new-hint' })).rejects.toMatchObject({ status: 400 });
  const done = await applyAttemptAction(db, {
    ...mutable, expectedVersion: 1, actionId: 'done', action: { type: 'submit', response: { type: 'text', text: 'ss -l -t  ' } },
  });
  expect(done.completed).toBe(true);
  expect(await applyAttemptAction(db, hintAction)).toEqual(hinted);
  expect(JSON.parse(String((await db.execute('SELECT outcome FROM learning_review_events')).rows[0].outcome))).toMatchObject({ grade: 2 });
  await expect(startAttempt(db, { exerciseId, mode: 'review', now })).rejects.toMatchObject({ status: 409 });
});

it('persists a simulated transition and rubric without scheduling manual work', async () => {
  expect((await importLearningPack(db, pilot, { dryRun: false })).ok).toBe(true);
  const initial = await startAttempt(db, { exerciseId: 'linux.diagnose-loopback', mode: 'review', now });
  const mutable = { attemptId: initial.id, now };
  expect(initial.exercise.step?.prompt).toContain('IPv4');
  expect(JSON.stringify(initial)).not.toContain('Identify the reported PID');
  const transition = await applyAttemptAction(db, {
    ...mutable, expectedVersion: 0, actionId: 'first', action: { type: 'submit', response: { type: 'text', text: '127.0.0.1' } },
  });
  expect(transition.exercise.step?.prompt).toContain('Identify the reported PID');
  const rubric = await applyAttemptAction(db, {
    ...mutable, expectedVersion: 1, actionId: 'second', action: { type: 'submit', response: { type: 'text', text: 'Example report' } },
  });
  expect(rubric.rubric).toBeDefined();
  expect((await applyAttemptAction(db, {
    ...mutable, expectedVersion: 2, actionId: 'third', action: { type: 'self-assess' },
  })).completed).toBe(true);
  expect((await db.execute('SELECT * FROM learning_review_events')).rows).toEqual([]);
});

it('explains an incorrect answer only after repeated failures complete the review', async () => {
  const initial = await startAttempt(db, { exerciseId, mode: 'review', now });
  const action = { type: 'submit', response: { type: 'text', text: 'incorrect' } } as const;
  for (let version = 0; version < 3; version++) {
    const result = await applyAttemptAction(db, { attemptId: initial.id, now, expectedVersion: version, actionId: String(version), action });
    expect(result.completed).toBe(version === 2);
    expect(result.feedback?.includes('options select')).toBe(version === 2);
  }
  expect(JSON.parse(String((await db.execute('SELECT outcome FROM learning_review_events')).rows[0].outcome))).toMatchObject({ grade: 1 });
});

it('offers first recall separately on the seeded pilot and schedules it only after a scored response', async () => {
  const { buildLearningSession, defaultAllocation } = await import('@/lib/learning/session');
  expect((await importLearningPack(db, pilot, { dryRun: false })).ok).toBe(true);
  const options = { topics: ['linux'], minutes: 30, allocation: defaultAllocation, now };
  const plan = await buildLearningSession(db, options);
  const candidate = plan.initialReview;
  expect(plan.review).toEqual([]);
  const firstRecall = pilot.exercises.filter(({ type }) => type === 'command-recall')
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  expect(candidate?.id).toBe(firstRecall.id);

  const practice = await startAttempt(db, { exerciseId: candidate!.id, mode: 'practice', now });
  if (!firstRecall.answer || typeof firstRecall.answer.canonical !== 'string') throw new Error('Missing command recall answer.');
  const response = { type: 'text', text: firstRecall.answer.canonical } as const;
  await applyAttemptAction(db, { attemptId: practice.id, expectedVersion: 0, actionId: 'practice', action: { type: 'submit', response }, now });
  expect((await db.execute('SELECT * FROM learning_review_state')).rows).toEqual([]);

  const review = await startAttempt(db, { exerciseId: candidate!.id, mode: 'review', now });
  expect((await db.execute('SELECT * FROM learning_review_state')).rows).toEqual([]);
  const result = await applyAttemptAction(db, {
    attemptId: review.id, expectedVersion: 0, actionId: 'review', action: { type: 'submit', response }, now,
  });
  expect(result.completed).toBe(true);
  expect((await buildLearningSession(db, options)).initialReview?.id).not.toBe(candidate!.id);
  expect((await buildLearningSession(db, options)).review).toEqual([]);
  const due = await buildLearningSession(db, { ...options, now: new Date('2026-11-30T12:00:00Z') });
  expect(due.review.map(({ id }) => id)).toEqual([candidate!.id]);
});
