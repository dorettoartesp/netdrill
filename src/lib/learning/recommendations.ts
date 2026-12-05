import type { Client } from '@libsql/client';
import type { Lesson } from './content';
import { listLearningEntities } from './catalog';
import { getCompetencyEvidence } from './progress';

/** Public recommendation text and advisory lesson links. */
export interface LessonRecommendation {
  id: string;
  title: string;
  reason: string;
  prerequisites: { id: string; title: string }[];
}

/** Recommends the next incomplete lesson, preferring lessons with completed or demonstrated prerequisites. */
export async function recommendLesson(db: Client, { topics, now, moduleId }: { topics: string[]; now: Date; moduleId?: string }): Promise<LessonRecommendation | null> {
  const [entities, modules, progress] = await Promise.all([
    listLearningEntities(db, { kind: 'lesson' }),
    listLearningEntities(db, { kind: 'module' }),
    db.execute("SELECT lesson_id, status FROM learning_lesson_progress"),
  ]);
  const positions = new Map(modules.map(({ id }, index) => [id, index]));
  const lessons = entities.map(({ body, topic }) => ({ lesson: body as Lesson, topic }))
    .sort((a, b) => a.topic.localeCompare(b.topic)
      || (positions.get(a.lesson.moduleId) ?? 0) - (positions.get(b.lesson.moduleId) ?? 0)
      || a.lesson.position - b.lesson.position || a.lesson.id.localeCompare(b.lesson.id));
  const completed = new Set(progress.rows.filter(row => row.status === 'completed').map(row => row.lesson_id));
  const opened = new Set(progress.rows.filter(row => row.status === 'opened').map(row => row.lesson_id));
  const candidates = lessons.filter(({ lesson, topic }) => (!topics.length || topics.includes(topic)) && (!moduleId || lesson.moduleId === moduleId) && !completed.has(lesson.id));
  const prerequisiteIds = new Set(candidates.flatMap(({ lesson }) => lesson.prerequisiteIds));
  const prerequisites = lessons.filter(({ lesson }) => prerequisiteIds.has(lesson.id) && !completed.has(lesson.id));
  const competencyIds = Array.from(new Set(prerequisites.flatMap(({ lesson }) => lesson.competencyIds ?? [])));
  const evidence = new Map(await Promise.all(competencyIds.map(async id => [id, await getCompetencyEvidence(db, id, now)] as const)));
  const evidenced = new Set(prerequisites.filter(({ lesson }) => lesson.competencyIds?.length &&
    lesson.competencyIds.every(id => {
      const recall = evidence.get(id);
      return recall?.lastSuccessfulRecall && (recall.recentAccuracy ?? 0) >= 0.5;
    })).map(({ lesson }) => lesson.id));
  /** Checks a prerequisite without restricting direct access to the lesson. */
  const ready = (id: string) => completed.has(id) || evidenced.has(id);
  const next = candidates.find(({ lesson }) => opened.has(lesson.id))
    ?? candidates.find(({ lesson }) => lesson.prerequisiteIds.every(ready)) ?? candidates[0];
  if (!next) return null;
  const { lesson } = next;
  return {
    id: lesson.id, title: lesson.title,
    reason: opened.has(lesson.id) ? 'Continue an opened lesson.' : 'Next incomplete lesson in the selected curriculum.',
    prerequisites: lesson.prerequisiteIds.filter(id => !ready(id)).map(id => ({
      id, title: lessons.find(entry => entry.lesson.id === id)?.lesson.title ?? id,
    })),
  };
}
