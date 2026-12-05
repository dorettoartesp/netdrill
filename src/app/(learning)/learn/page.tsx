import React from 'react';
import { CurriculumView } from '@/components/learning/CurriculumView';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';
import { listLearningEntities } from '@/lib/learning/catalog';
import { recommendLesson } from '@/lib/learning/recommendations';
import type { Command, LearningPack, Lesson } from '@/lib/learning/content';

/** Loads the curriculum from the authored catalog. */
export default async function LearnPage({ searchParams }: { searchParams?: Promise<{ topic?: string; module?: string; q?: string }> }) {
  const query = await searchParams;
  return withLearningCatalog(async (db) => {
    const [topics, modules, lessons, commands] = await Promise.all([
      listLearningEntities(db, { kind: 'topic' }),
      listLearningEntities(db, { kind: 'module' }),
      listLearningEntities(db, { kind: 'lesson' }),
      listLearningEntities(db, { kind: 'command' }),
    ]);
    const entries = lessons.map(({ body }) => body as Lesson);
    const topicBodies = topics.map(({ body }) => body as LearningPack['topic']);
    const moduleBodies = modules.map(({ body }) => body as LearningPack['modules'][number]);
    const selectedTopic = topicBodies.find(topic => topic.slug === query?.topic) ?? topicBodies[0];
    const candidates = moduleBodies.filter(module => module.id.startsWith(`${selectedTopic?.slug}.`))
      .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
    const selectedModule = candidates.find(module => module.id === query?.module) ?? candidates[0];
    const [recommended, progress] = await Promise.all([
      selectedModule ? recommendLesson(db, { topics: selectedTopic ? [selectedTopic.slug] : [], moduleId: selectedModule.id, now: new Date() }) : null,
      db.execute("SELECT lesson_id FROM learning_lesson_progress WHERE status = 'completed'"),
    ]);
    const recommendation = entries.find(lesson => lesson.id === recommended?.id);
    const commandsById = new Map(commands.map(({ id, body }) => [id, body as Command]));
    const advancedExample = recommendation?.sections.flatMap((section) => {
      if (section.type !== 'worked-example') return [];
      const example = commandsById.get(section.commandId)?.examples.find(({ id, difficulty }) => id === section.exampleId && difficulty === 'advanced');
      return example ? [{ label: example.title, key: `${section.commandId}:${example.id}` }] : [];
    })[0];
    return <CurriculumView topics={topics.map(({ body }) => body as LearningPack['topic'])}
      modules={moduleBodies} selectedTopic={selectedTopic?.slug} selectedModule={selectedModule?.id}
      query={typeof query?.q === 'string' ? query.q : ''} completedIds={progress.rows.map(row => String(row.lesson_id))}
      lessons={entries} recommendation={recommendation} advancedExample={advancedExample} />;
  });
}
