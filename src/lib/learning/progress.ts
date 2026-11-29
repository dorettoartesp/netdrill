import type { Client } from '@libsql/client';
import type { Exercise } from './content';
import type { RecallEvidence } from './grading';

/** Completed, automatically assessed recall without assistance. */
export function isUnaidedEvidence(e: RecallEvidence): boolean {
  return e.completed && e.mode !== 'guided' && !e.selfAssessed && !e.hintsUsed && !e.revealed;
}

/** Recent evidence grouped by exercise type, retaining unknown accuracy. */
export interface CompetencyEvidence {
  attempts: number;
  recentAccuracy: number | null;
  lastSuccessfulRecall: string | null;
  due: boolean;
  dimensions: Partial<Record<Exercise['type'], Omit<CompetencyEvidence, 'dimensions'>>>;
}

/** Reads recorded recall for exercises linked to one competency. */
export async function getCompetencyEvidence(db: Client, competencyId: string, now = new Date()): Promise<CompetencyEvidence> {
  const { rows } = await db.execute({
    sql: `SELECT json_extract(e.body, '$.type') AS type, a.evidence, a.completed_at, r.due_at
      FROM learning_entities e LEFT JOIN learning_attempts a ON a.exercise_id = e.id AND a.completed_at IS NOT NULL
      LEFT JOIN learning_review_state r ON r.exercise_id = e.id
      WHERE e.kind = 'exercise' AND EXISTS (SELECT 1 FROM json_each(e.body, '$.competencyIds') WHERE value = ?)
      ORDER BY a.completed_at DESC, a.attempt_id`,
    args: [competencyId],
  });
  /** Summarizes a scope without promoting assisted outcomes to unaided accuracy. */
  function summarize(scope: typeof rows) {
    const attempts = scope.filter(row => row.evidence !== null);
    const recall = attempts.map(row => ({ row, evidence: JSON.parse(String(row.evidence)) as RecallEvidence }))
      .filter(({ evidence }) => isUnaidedEvidence(evidence));
    const recent = recall.slice(0, 10);
    return {
      attempts: attempts.length,
      recentAccuracy: recent.length ? recent.filter(({ evidence }) => evidence.correct).length / recent.length : null,
      lastSuccessfulRecall: (recall.find(({ evidence }) => evidence.correct)?.row.completed_at as string | undefined) ?? null,
      due: scope.some(row => typeof row.due_at === 'string' && row.due_at <= now.toISOString()),
    };
  }
  const dimensions: CompetencyEvidence['dimensions'] = {};
  for (const type of Array.from(new Set(rows.map(row => row.type as Exercise['type'])))) {
    dimensions[type] = summarize(rows.filter(row => row.type === type));
  }
  return { ...summarize(rows), dimensions };
}
