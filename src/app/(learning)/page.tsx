import React from 'react';
import { requirePageSession } from '@/lib/learning/page-session';
import { redirect } from 'next/navigation';
import { LearningHome } from '@/components/learning/LearningHome';
import { listLearningEntities } from '@/lib/learning/catalog';
import { recommendLesson } from '@/lib/learning/recommendations';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';

/** Displays the learning dashboard and preserves bookmarked legacy sessions. */
export default async function Home({ searchParams: queryParams }: { searchParams?: Promise<{ topics?: string; duration?: string }> }) {
  const searchParams = await queryParams;
  await requirePageSession();
  if (searchParams?.topics) {
    redirect('/legacy?' + new URLSearchParams({ topics: searchParams.topics, duration: searchParams.duration ?? '15' }));
  }
  const [recommendation, lessons] = await withLearningCatalog(db => Promise.all([
    recommendLesson(db, { topics: [], now: new Date() }),
    listLearningEntities(db, { kind: 'lesson' }),
  ]));
  return <LearningHome recommendation={recommendation} hasLessons={lessons.length > 0} />;
}
