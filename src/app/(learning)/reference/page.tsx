import React from 'react';
import { ReferenceView } from '@/components/learning/ReferenceView';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';
import { listLearningEntities } from '@/lib/learning/catalog';
import { getReferenceResults } from '@/lib/learning/reference-results';

/** Searches or browses the independently available technical reference. */
export default async function ReferencePage({ searchParams: queryParams }: { searchParams: Promise<{ q?: string; topic?: string }> }) {
  const searchParams = await queryParams;
  const query = typeof searchParams.q === 'string' ? searchParams.q : '';
  return withLearningCatalog(async (db) => {
    const topics = (await listLearningEntities(db, { kind: 'topic' })).map(({ id, body }) => ({ id, title: (body as { title: string }).title }));
    const topic = topics.find(item => item.id === searchParams.topic)?.id ?? '';
    return <ReferenceView query={query} topics={topics} topic={topic} results={await getReferenceResults(db, query, topic)} />;
  });
}
