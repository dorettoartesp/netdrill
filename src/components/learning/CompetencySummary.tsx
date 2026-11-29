import React from 'react';
import type { CompetencyEvidence } from '@/lib/learning/progress';

/** Displays observed evidence and labels missing measurements as unknown. */
export function CompetencySummary({ title, evidence }: { title: string; evidence: CompetencyEvidence }) {
  return <article>
    <h3>{title}</h3>
    <p>{evidence.attempts} completed attempts · {evidence.due ? 'Review due' : 'No review due'}</p>
    <p>Recent unaided accuracy: {evidence.recentAccuracy === null ? 'Unknown' : evidence.recentAccuracy.toLocaleString('en', { style: 'percent' })}</p>
    <p>Last successful recall: {evidence.lastSuccessfulRecall?.slice(0, 10) ?? 'Unknown'}</p>
    <ul>{Object.entries(evidence.dimensions).map(([type, dimension]) => <li key={type}>
      {type.replaceAll('-', ' ')}: {dimension.recentAccuracy === null ? 'Unknown' : dimension.recentAccuracy.toLocaleString('en', { style: 'percent' })}
      {dimension.due ? ' · Review due' : ''}
    </li>)}</ul>
  </article>;
}
