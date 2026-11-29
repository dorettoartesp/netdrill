import React from 'react';
import { CurriculumView } from '@/components/learning/CurriculumView';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';
import { listLearningEntities } from '@/lib/learning/catalog';
import type { Command, LearningPack, Lesson } from '@/lib/learning/content';

/** Loads the curriculum from the authored catalog. */
export default async function LearnPage() {
  return withLearningCatalog(async (db) => {
    const [topics, modules, lessons, commands] = await Promise.all([
      listLearningEntities(db, { kind: 'topic' }),
      listLearningEntities(db, { kind: 'module' }),
      listLearningEntities(db, { kind: 'lesson' }),
      listLearningEntities(db, { kind: 'command' }),
    ]);
    const entries = lessons.map(({ body }) => body as Lesson);
    const recommendation = entries[0];
    const commandsById = new Map(commands.map(({ id, body }) => [id, body as Command]));
    const advancedExample = recommendation?.sections.flatMap((section) => {
      if (section.type !== 'worked-example') return [];
      const example = commandsById.get(section.commandId)?.examples.find(({ id, difficulty }) => id === section.exampleId && difficulty === 'advanced');
      return example ? [{ label: example.title, key: `${section.commandId}:${example.id}` }] : [];
    })[0];
    return <CurriculumView topics={topics.map(({ body }) => body as LearningPack['topic'])}
      modules={modules.map(({ body }) => body as LearningPack['modules'][number])}
      lessons={entries} recommendation={recommendation} advancedExample={advancedExample} />;
  });
}
