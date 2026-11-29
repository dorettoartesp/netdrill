import React from 'react';
import Link from 'next/link';
import type { LessonRecommendation } from '@/lib/learning/recommendations';

/** Presents the next lesson and direct links to each learning activity. */
export function LearningHome({ recommendation, hasLessons = Boolean(recommendation) }: {
  recommendation: LessonRecommendation | null; hasLessons?: boolean;
}) {
  return <>
    <h1>Home</h1><p>Learning workspace</p>
    <div className="learning-workspace-grid">
      <div>
        <section className="learning-workspace-panel">
          {recommendation ? <>
            <p>Recommended lesson</p><h2>{recommendation.title}</h2><p>{recommendation.reason}</p>
            <Link href={'/learn/' + recommendation.id}>Start lesson</Link>
          </> : hasLessons ? <><h2>Curriculum up to date</h2><p>Revisit a lesson or continue with practice.</p></> :
            <><h2>No learning packs</h2><p>Import a content pack or run <code>npm run db:seed-learning</code> to add the pilot catalog.</p>
              <Link href="/import">Import content</Link></>}
        </section>
        <section><h2>Curriculum</h2><Link href="/learn">Browse all lessons</Link></section>
      </div>
      <aside className="learning-workspace-panel"><h2>Continue learning</h2><ul>
        <li><Link href="/practice">Open practice</Link></li>
        <li><Link href="/review">Plan review</Link></li>
        <li><Link href="/reference">Browse reference</Link></li>
        <li><Link href="/legacy">Legacy drills</Link></li>
      </ul></aside>
    </div>
  </>;
}
