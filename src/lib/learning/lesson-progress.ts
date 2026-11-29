import type { Client } from '@libsql/client';

/** Whether the learner has opened or completed a lesson. */
export type LessonStatus = 'opened' | 'completed';

/** Reads saved progress, treating an unopened lesson as null. */
export async function getLessonStatus(db: Client, id: string): Promise<LessonStatus | null> {
  const { rows } = await db.execute({ sql: 'SELECT status FROM learning_lesson_progress WHERE lesson_id = ?', args: [id] });
  const status = rows[0]?.status;
  return status === 'opened' || status === 'completed' ? status : null;
}

/** Saves progress only for an existing lesson and preserves completion on reopen. */
export async function saveLessonStatus(db: Client, id: string, status: LessonStatus): Promise<boolean> {
  const result = await db.execute({
    sql: `INSERT INTO learning_lesson_progress (lesson_id, status, updated_at)
          SELECT id, ?, ? FROM learning_entities WHERE id = ? AND kind = 'lesson'
          ON CONFLICT(lesson_id) DO UPDATE SET
            status = CASE WHEN learning_lesson_progress.status = 'completed' THEN 'completed' ELSE excluded.status END,
            updated_at = CASE WHEN learning_lesson_progress.status = excluded.status OR learning_lesson_progress.status = 'completed'
                              THEN learning_lesson_progress.updated_at ELSE excluded.updated_at END`,
    args: [status, new Date().toISOString(), id],
  });
  return result.rowsAffected > 0;
}
