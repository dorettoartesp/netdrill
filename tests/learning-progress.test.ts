import { expect, it } from 'vitest';
import { isUnaidedEvidence } from '../src/lib/learning/progress';

it('excludes guided evidence from unaided accuracy', () => {
  const evidence = { mode: 'guided' as const, completed: true, correct: true, unaidedErrors: 0, hintsUsed: 0, revealed: false, noRecall: false };
  expect(isUnaidedEvidence(evidence)).toBe(false);
  expect(isUnaidedEvidence({ ...evidence, mode: 'practice' })).toBe(true);
});

import { createClient } from '@libsql/client';
import { initializeLearningStorage } from '../src/lib/learning/storage';
import { getCompetencyEvidence } from '../src/lib/learning/progress';

it('keeps no evidence unknown and measures only recorded unaided attempts', async () => {
  const db = createClient({ url: ':memory:' });
  try {
    await initializeLearningStorage(db);
    await db.execute({ sql: 'INSERT INTO learning_entities VALUES (?, ?, ?, ?, ?, ?)',
      args: ['linux.a', 'exercise', 'linux', JSON.stringify({ type: 'command-recall', competencyIds: ['linux.tcp'] }), '', ''] });
    expect(await getCompetencyEvidence(db, 'linux.tcp')).toMatchObject({ attempts: 0, recentAccuracy: null, lastSuccessfulRecall: null });
    for (const [id, mode, correct] of [['one', 'guided', true], ['two', 'practice', false], ['three', 'practice', true]] as const) {
      await db.execute({ sql: 'INSERT INTO learning_attempts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        args: [id, 'linux.a', mode, '{}', JSON.stringify({ mode, completed: true, correct, hintsUsed: 0, revealed: false }), 1, '', '', '2026-11-01'] });
    }
    expect(await getCompetencyEvidence(db, 'linux.tcp')).toMatchObject({
      attempts: 3, recentAccuracy: 0.5, lastSuccessfulRecall: '2026-11-01',
      dimensions: { 'command-recall': { attempts: 3, recentAccuracy: 0.5 } },
    });
  } finally { db.close(); }
});
