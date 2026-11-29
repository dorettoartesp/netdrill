import { expect, it } from 'vitest';
import { createClient } from '@libsql/client';
import { initializeLearningStorage } from '../src/lib/learning/storage';
import { recommendLesson } from '../src/lib/learning/recommendations';

it('returns no recommendation for an empty catalog', async () => {
  const db = createClient({ url: ':memory:' });
  try {
    await initializeLearningStorage(db);
    expect(await recommendLesson(db, {topics: [], now: new Date()})).toBeNull();
  } finally { db.close(); }
});

it('uses evidenced prerequisite competencies without locking the dependent lesson', async () => {
  const db = createClient({ url: ':memory:' });
  try {
    await initializeLearningStorage(db);
    for (const [id, kind, body] of [
      ['linux.advanced', 'lesson', { id: 'linux.advanced', title: 'Advanced', position: 1, prerequisiteIds: ['linux.basics'] }],
      ['linux.basics', 'lesson', { id: 'linux.basics', title: 'Basics', position: 2, prerequisiteIds: [], competencyIds: ['linux.tcp'] }],
      ['linux.recall', 'exercise', { type: 'concept-recall', competencyIds: ['linux.tcp'] }],
    ] as const) await db.execute({
      sql: 'INSERT INTO learning_entities VALUES (?, ?, ?, ?, ?, ?)', args: [id, kind, 'linux', JSON.stringify(body), '', ''],
    });
    const now = new Date('2026-11-28T12:00:00Z');
    expect((await recommendLesson(db, { topics: [], now }))?.id).toBe('linux.basics');
    await db.execute({
      sql: 'INSERT INTO learning_attempts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      args: ['one', 'linux.recall', 'practice', '{}', JSON.stringify({ mode: 'practice', completed: true, correct: true, hintsUsed: 0, revealed: false }), 1, '', '', now.toISOString()],
    });
    expect(await recommendLesson(db, { topics: [], now })).toMatchObject({ id: 'linux.advanced', prerequisites: [] });
  } finally { db.close(); }
});
