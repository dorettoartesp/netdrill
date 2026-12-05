import React from 'react';
import { z } from 'zod';
import { PracticeSession } from '@/components/learning/PracticeSession';
import { AttemptError, getAttempt } from '@/lib/learning/attempts';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';
import { listLearningEntities } from '@/lib/learning/catalog';
import type { LearningPack, Lesson } from '@/lib/learning/content';

/** Opens an authorized practice screen without serializing authored exercise bodies. */
export default async function PracticePage({ searchParams: queryParams }: { searchParams: Promise<{ exercise?: string; attempt?: string; mode?: string; scope?: string }> }) {
  const searchParams = await queryParams;
  return withLearningCatalog(async (db) => {
    const review = searchParams.mode === 'review';
    const [result, topics, modules, lessons] = await Promise.all([
      db.execute(`SELECT id, topic, json_extract(body, '$.type') AS exercise_type
        FROM learning_entities WHERE kind = 'exercise' ORDER BY id`),
      listLearningEntities(db, { kind: 'topic' }),
      listLearningEntities(db, { kind: 'module' }),
      listLearningEntities(db, { kind: 'lesson' }),
    ]);
    const topicBodies = topics.map(({ body }) => body as LearningPack['topic']);
    const moduleBodies = modules.map(({ body }) => body as LearningPack['modules'][number]);
    const lessonBodies = lessons.map(({ body }) => body as Lesson);
    const scope = typeof searchParams.scope === 'string' ? searchParams.scope : '';
    const scopedTopic = topics.find(item => item.id === scope);
    const scopedModule = moduleBodies.find(item => item.id === scope);
    const scopedLesson = lessonBodies.find(item => item.id === scope);
    const selectedLessons = scopedLesson ? [scopedLesson] : scopedModule ? lessonBodies.filter(lesson => lesson.moduleId === scopedModule.id) : [];
    const orderedIds = [...new Set(selectedLessons.flatMap(lesson => [...lesson.exerciseIds, ...lesson.sections.flatMap(section => section.type === 'practice' ? [section.exerciseId] : [])]))];
    const order = new Map(orderedIds.map((id, index) => [id, index]));
    const activeScope = scopedTopic?.id ?? scopedModule?.id ?? scopedLesson?.id ?? '';
    const exercises = result.rows.filter(row =>
      (!review || row.exercise_type !== 'guided-typing') &&
      (scopedTopic ? row.topic === scopedTopic.id : scopedModule || scopedLesson ? order.has(String(row.id)) : true)
    ).sort((a, b) => (order.get(String(a.id)) ?? 0) - (order.get(String(b.id)) ?? 0)).map(row => {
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
      <form action="/practice" className="learning-scope-form">
        {review && <input type="hidden" name="mode" value="review" />}
        <label htmlFor="practice-scope">Curriculum scope</label>
        <select id="practice-scope" name="scope" defaultValue={activeScope}>
          <option value="">All topics</option>
          {topicBodies.map(topic => <optgroup key={topic.slug} label={topic.title}>
            <option value={topic.slug}>{topic.title} — All lessons</option>
            {moduleBodies.filter(module => module.id.startsWith(`${topic.slug}.`)).flatMap(module => [
              <option key={module.id} value={module.id}>{module.title} — All lessons</option>,
              ...lessonBodies.filter(lesson => lesson.moduleId === module.id).map(lesson =>
                <option key={lesson.id} value={lesson.id}>{module.title} / {lesson.title}</option>),
            ])}
          </optgroup>)}
        </select>
        <button type="submit">Apply scope</button>
      </form>
      <PracticeSession key={`${activeScope}:${review}:${searchParams.attempt ?? ''}`} exercises={exercises} selectedId={selectedId} review={review} initial={initial} />
    </>;
  });
}
