import React from 'react';
import Link from 'next/link';
import { CompetencySummary } from '@/components/learning/CompetencySummary';
import { ReviewSettings } from '@/components/learning/ReviewSettings';
import { listLearningEntities } from '@/lib/learning/catalog';
import { withLearningCatalog } from '@/lib/learning/learner-catalog';
import { getCompetencyEvidence } from '@/lib/learning/progress';
import { recommendLesson } from '@/lib/learning/recommendations';
import { allocateMinutes, buildLearningSession, defaultAllocation } from '@/lib/learning/session';

/** Shows an authorized preview of scheduled reviews and related study. */
export default async function ReviewPage({ searchParams: queryParams }: { searchParams: Promise<{ topic?: string | string[]; duration?: string; review?: string; practice?: string; learn?: string }> }) {
  const searchParams = await queryParams;
  return withLearningCatalog(async db => {
    const now = new Date();
    const [topicEntities, competencies] = await Promise.all([
      listLearningEntities(db, { kind: 'topic' }), listLearningEntities(db, { kind: 'competency' }),
    ]);
    const topics = topicEntities.map(({ id, body }) => ({ id, title: (body as { title: string }).title }));
    const selected = [searchParams.topic ?? []].flat().filter(id => topics.some(topic => topic.id === id));
    const minutes = searchParams.duration === 'untimed' ? null : [15, 30, 45, 60].find(value => String(value) === searchParams.duration) ?? 30;
    const allocation = {
      review: Number(searchParams.review ?? defaultAllocation.review),
      practice: Number(searchParams.practice ?? defaultAllocation.practice),
      learn: Number(searchParams.learn ?? defaultAllocation.learn),
    };
    let valid = true;
    try { allocateMinutes(minutes ?? 100, allocation); } catch { valid = false; }
    const [plan, recommendation, evidence] = await Promise.all([
      valid ? buildLearningSession(db, { topics: selected, minutes, allocation, now }) : null,
      recommendLesson(db, { topics: selected, now }),
      Promise.all(competencies.filter(({ topic }) => !selected.length || selected.includes(topic)).map(async ({ id, body }) => ({
        id, title: (body as { title: string }).title, evidence: await getCompetencyEvidence(db, id, now),
      }))),
    ]);
    return <>
      <h1>Review</h1>
      <p>Plan time for due reviews, targeted practice, and new lessons.</p>
      <div className="learning-columns learning-review-columns">
        <ReviewSettings topics={topics} selected={selected} minutes={minutes} allocation={allocation} />
        <section>
          <h2>Session preview</h2>
          {!plan && <p role="alert">Allocation must total 100%.</p>}
          {plan && <>
            <p>{plan.allocation ? `Approximate allocation: ${plan.allocation.review} min review / ${plan.allocation.practice} min practice / ${plan.allocation.learn} min learn` : 'Untimed session'}</p>
            {(['review', 'practice', 'learn'] as const).map((key, index) => <section key={key}>
              <h3>{['Due queue', 'Targeted practice', 'New learning'][index]}</h3>
              {plan[key].length ? <ol>{plan[key].map(item => <li key={item.id}><Link className="learning-action"
                href={key === 'learn' ? `/learn/${item.id}` : `/practice?exercise=${encodeURIComponent(item.id)}&mode=${key}`}>
                {item.title}
              </Link></li>)}</ol> : <p>{key === 'review' ? 'No reviews due.' : 'No eligible items.'}</p>}
            </section>)}
            {plan.initialReview && <section>
              <h3>First review</h3>
              <p>Recall this exercise to establish its review schedule.</p>
              <Link className="learning-action" href={`/practice?exercise=${encodeURIComponent(plan.initialReview.id)}&mode=review`}>
                Start first review: {plan.initialReview.title}
              </Link>
            </section>}
          </>}
          <h3>Recommended lesson</h3>
          {recommendation ? <>
            <Link href={`/learn/${recommendation.id}`}>{recommendation.title}</Link>
            <p>{recommendation.reason}</p>
            {recommendation.prerequisites.length > 0 && <><p>Suggested preparation</p><ul>
              {recommendation.prerequisites.map(item => <li key={item.id}><Link href={`/learn/${item.id}`}>{item.title}</Link></li>)}
            </ul></>}
          </> : <p>No lesson recommended.</p>}
        </section>
      </div>
      <section><h2>Competency evidence</h2>
        {evidence.length ? evidence.map(({ id, ...props }) => <CompetencySummary key={id} {...props} />) : <p>No competencies available.</p>}
      </section>
    </>;
  });
}
