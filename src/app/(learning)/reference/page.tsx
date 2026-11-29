import React from 'react';
import { ReferenceView } from '@/components/learning/ReferenceView';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';
import { getReferenceResults } from '@/lib/learning/reference-results';

/** Searches or browses the independently available technical reference. */
export default async function ReferencePage({ searchParams }: { searchParams: { q?: string } }) {
  const query = typeof searchParams.q === 'string' ? searchParams.q : '';
  return withLearningCatalog(async (db) => <ReferenceView query={query} results={await getReferenceResults(db, query)} />);
}
