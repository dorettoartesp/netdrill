import React from 'react';
import { z } from 'zod';
import { PracticeSession } from '@/components/learning/PracticeSession';
import { AttemptError, getAttempt } from '@/lib/learning/attempts';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';

/** Opens an authorized practice screen without serializing authored exercise bodies. */
export default async function PracticePage({ searchParams: queryParams }: { searchParams: Promise<{ exercise?: string; attempt?: string; mode?: string }> }) {
  const searchParams = await queryParams;
  return withLearningCatalog(async (db) => {
    const review = searchParams.mode === 'review';
    const { rows } = await db.execute(`SELECT id, json_extract(body, '$.type') AS exercise_type
      FROM learning_entities WHERE kind = 'exercise' ORDER BY id`);
    const exercises = rows.filter((row) => !review || row.exercise_type !== 'guided-typing').map((row) => {
      const id = String(row.id);
      const label = id.slice(id.indexOf('.') + 1).replaceAll('-', ' ');
      return { id, label: label[0].toUpperCase() + label.slice(1), mode: row.exercise_type === 'guided-typing' ? 'guided' as const : 'practice' as const };
    });
    let initial;
    if (z.uuid().safeParse(searchParams.attempt).success) {
      try { initial = await getAttempt(db, searchParams.attempt!); }
      catch (error) { if (!(error instanceof AttemptError && error.status === 404)) throw error; }
    }
    const selectedId = exercises.find(({ id }) => id === searchParams.exercise)?.id;
    return <>
      <h1>Practice</h1>
      <PracticeSession exercises={exercises} selectedId={selectedId} review={review} initial={initial} />
    </>;
  });
}
