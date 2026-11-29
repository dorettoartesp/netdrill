import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getLearningEntity } from '@/lib/learning/catalog';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';
import { getLessonStatus } from '@/lib/learning/lesson-progress';
import type { Command, LearningPack, Lesson } from '@/lib/learning/content';
import { LessonView } from '@/components/learning/LessonView';
import { LessonProgress } from '@/components/learning/LessonProgress';
import { CommandAnatomy } from '@/components/learning/CommandAnatomy';
import { ConceptDetail, ProcedureDetail } from '@/components/learning/ReferenceDetail';

/** Loads public lesson content independently of progress on its recommended prerequisites. */
export default async function LessonPage({ params: routeParams, searchParams: queryParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ example?: string }> }) {
  const searchParams = await queryParams;
  const params = await routeParams;
  return withLearningCatalog(async (db) => {
    const entry = await getLearningEntity(db, params.id);
    if (entry?.kind !== 'lesson') notFound();
    const lesson = entry.body as Lesson;
    const sections: { id: string; label: string; content: React.ReactNode }[] = [];
    const examples: { command: Command; exampleId: string; label: string }[] = [];

    const records = await Promise.all(lesson.sections.map((section) => {
      if (section.type === 'concept') return getLearningEntity(db, section.conceptId);
      if (section.type === 'worked-example') return getLearningEntity(db, section.commandId);
      if (section.type === 'procedure') return getLearningEntity(db, section.procedureId);
      return null;
    }));
    let workedAt = -1;
    lesson.sections.forEach((section, index) => {
      const record = records[index];
      const id = `section-${index + 1}`;
      if (section.type === 'text') sections.push({ id, label: 'Context', content: <><h2>Context</h2><p>{section.text}</p></> });
      if (section.type === 'concept' && record?.kind === 'concept') {
        const concept = record.body as LearningPack['concepts'][number];
        sections.push({ id, label: concept.title, content: <ConceptDetail concept={concept} /> });
      }
      if (section.type === 'worked-example' && record?.kind === 'command') {
        const command = record.body as Command;
        const example = command.examples.find(({ id }) => id === section.exampleId);
        if (example) {
          if (workedAt === -1) workedAt = sections.length;
          examples.push({ command, exampleId: example.id, label: example.title });
        }
      }
      if (section.type === 'procedure' && record?.kind === 'procedure') {
        const procedure = record.body as LearningPack['procedures'][number];
        sections.push({ id, label: procedure.title, content: <ProcedureDetail procedure={procedure} /> });
      }
    });
    if (examples.length) {
      const selected = examples.find(({ command, exampleId }) => searchParams.example === `${command.id}:${exampleId}`) ?? examples[0];
      sections.splice(workedAt, 0, { id: 'command-anatomy', label: 'Command anatomy', content: <>
        <h2>Command anatomy</h2><CommandAnatomy command={selected.command} mode="anatomy" />
      </> }, { id: 'worked-examples', label: 'Worked examples', content: <>
        <h2>Worked examples</h2>
        <ol>{examples.map((example) => {
          const key = `${example.command.id}:${example.exampleId}`;
          return <li key={key}><Link aria-current={example === selected ? 'true' : undefined}
            href={`?example=${encodeURIComponent(key)}#worked-examples`}>{example.label}</Link></li>;
        })}</ol>
        <CommandAnatomy command={selected.command} exampleId={selected.exampleId} mode="example" />
      </> });
    }
    const exerciseIds = new Set([...lesson.exerciseIds, ...lesson.sections.flatMap((section) => section.type === 'practice' ? [section.exerciseId] : [])]);
    const exerciseLinks = Array.from(exerciseIds, (id, index) => ({ id, label: `Exercise ${index + 1}` }));
    const prerequisites = (await Promise.all(lesson.prerequisiteIds.map((id) => getLearningEntity(db, id))))
      .flatMap((record) => record?.kind === 'lesson' ? [{ id: record.id, label: (record.body as Lesson).title }] : []);
    return <LessonView prerequisites={prerequisites} lesson={lesson} sections={sections} exerciseLinks={exerciseLinks} progress={<LessonProgress key={lesson.id}
      id={lesson.id} initial={await getLessonStatus(db, lesson.id)} />} />;
  });
}
