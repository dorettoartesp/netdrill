import { expect, it } from 'vitest';
import { allocateMinutes } from '../src/lib/learning/session';

it('allocates 30 minutes across the default buckets', () => {
  expect(allocateMinutes(30, { review: 50, practice: 30, learn: 20 })).toEqual({ review: 15, practice: 9, learn: 6 });
  expect(() => allocateMinutes(30, { review: 50, practice: 30, learn: 19 })).toThrow();
});

import { createClient } from '@libsql/client';
import { initializeLearningStorage } from '../src/lib/learning/storage';
import { buildLearningSession, defaultAllocation } from '../src/lib/learning/session';

it('keeps lessons in module order and reallocates only to items that fit', async () => {
  const db = createClient({ url: ':memory:' });
  try {
    await initializeLearningStorage(db);
    const items = [
      ['linux.a', 'module', { position: 1 }],
      ['linux.b', 'module', { position: 2 }],
      ['linux.long', 'lesson', { moduleId: 'linux.a', position: 1, estimatedMinutes: 60 }],
      ['linux.first', 'lesson', { moduleId: 'linux.a', position: 2, estimatedMinutes: 7 }],
      ['linux.second', 'lesson', { moduleId: 'linux.b', position: 1, estimatedMinutes: 7 }],
    ] as const;
    for (const [id, kind, body] of items) await db.execute({
      sql: 'INSERT INTO learning_entities VALUES (?, ?, ?, ?, ?, ?)',
      args: [id, kind, 'linux', JSON.stringify(body), '', ''],
    });
    const plan = await buildLearningSession(db, { topics: [], minutes: 15, allocation: defaultAllocation, now: new Date() });
    expect(plan.review).toEqual([]);
    expect(plan.learn.map(item => item.id)).toEqual(['linux.first', 'linux.second']);
  } finally { db.close(); }
});

it('includes only due review exercises, ordered by due date then ID', async () => {
  const db = createClient({ url: ':memory:' });
  try {
    await initializeLearningStorage(db);
    for (const [id, due, type] of [
      ['linux.b', '2026-10-02', 'command-recall'], ['linux.a', '2026-10-02', 'command-recall'],
      ['linux.c', '2026-10-01', 'command-recall'], ['linux.future', '2027-01-01', 'command-recall'],
      ['linux.guided', '2026-10-01', 'guided-typing'],
    ]) {
      await db.execute({ sql: 'INSERT INTO learning_entities VALUES (?, ?, ?, ?, ?, ?)',
        args: [id, 'exercise', 'linux', JSON.stringify({ type }), '', ''] });
      await db.execute({ sql: 'INSERT INTO learning_review_state (exercise_id, due_at, updated_at) VALUES (?, ?, ?)',
        args: [id, due, ''] });
    }
    const plan = await buildLearningSession(db, { topics: ['linux'], minutes: null, allocation: defaultAllocation, now: new Date('2026-11-01') });
    expect(plan.review.map(item => item.id)).toEqual(['linux.c', 'linux.a', 'linux.b']);
    expect(plan.practice).toEqual([]);
    expect(plan.allocation).toBeNull();
  } finally { db.close(); }
});
