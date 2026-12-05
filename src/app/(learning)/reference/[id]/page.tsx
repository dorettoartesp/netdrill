import React from 'react';
import { notFound } from 'next/navigation';
import { ReferenceView } from '@/components/learning/ReferenceView';
import { CommandDetail, ConceptDetail, ProcedureDetail } from '@/components/learning/ReferenceDetail';
import { getLearningEntity, listLearningEntities } from '@/lib/learning/catalog';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';
import { getReferenceResults } from '@/lib/learning/reference-results';
import type { Command, LearningPack } from '@/lib/learning/content';

/** Displays an authored reference entry and its supporting sources. */
export default async function ReferenceEntry({ params: routeParams, searchParams: queryParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; topic?: string }> }) {
  const searchParams = await queryParams;
  const params = await routeParams;
  const query = typeof searchParams.q === 'string' ? searchParams.q : '';
  return withLearningCatalog(async (db) => {
    const entry = await getLearningEntity(db, params.id);
    if (!entry || !['command', 'concept', 'procedure'].includes(entry.kind)) notFound();
    const body = entry.body as Command | LearningPack['concepts'][number] | LearningPack['procedures'][number];
    const sources = await Promise.all(body.sourceIds.map((id) => getLearningEntity(db, id)));
    const related = entry.kind === 'command'
      ? (await Promise.all((body as Command).conceptIds.map((id) => getLearningEntity(db, id))))
        .flatMap((record) => record?.kind === 'concept'
          ? [{ id: record.id, title: (record.body as LearningPack['concepts'][number]).title }] : [])
      : [];
    const topics = (await listLearningEntities(db, { kind: 'topic' })).map(({ id, body }) => ({ id, title: (body as { title: string }).title }));
    const topic = topics.find(item => item.id === searchParams.topic)?.id ?? '';
    return <ReferenceView currentId={entry.id} query={query} topics={topics} topic={topic} results={await getReferenceResults(db, query, topic)}>
      <section aria-label="Selected entry">
        {entry.kind === 'command' ? <CommandDetail command={body as Command} related={related} /> : entry.kind === 'concept'
          ? <ConceptDetail concept={body as LearningPack['concepts'][number]} />
          : <ProcedureDetail procedure={body as LearningPack['procedures'][number]} />}
        {sources.some((source) => source?.kind === 'source') && <section><h3>Sources</h3><ul>{sources.flatMap((record) => {
          if (record?.kind !== 'source') return [];
          const source = record.body as LearningPack['sources'][number];
          return <li key={record.id}><a href={source.url}>{source.title}</a> · {source.platform} · {source.version}</li>;
        })}</ul></section>}
      </section>
    </ReferenceView>;
  });
}
