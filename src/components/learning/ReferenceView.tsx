import React from 'react';
import Link from 'next/link';

/** Public navigation metadata for a reference entry. */
export type ReferenceResult = { id: string; kind: 'command' | 'concept' | 'procedure'; label: string };

/** Displays search controls and pagelike navigation to reference entries. */
export function ReferenceView({ query, results, currentId, children, topics = [], topic = '' }: { query: string; results: ReferenceResult[]; currentId?: string; children?: React.ReactNode; topics?: { id: string; title: string }[]; topic?: string }) {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (topic) params.set('topic', topic);
  const suffix = params.size ? '?' + params.toString() : '';
  return <>
    <h1>Technical reference</h1>
    <form action="/reference" className="learning-scope-form">{topics.length > 0 && <><label htmlFor="reference-topic">Topic</label><select id="reference-topic" name="topic" defaultValue={topic}><option value="">All topics</option>{topics.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></>}<label htmlFor="reference-query">Search the reference</label><input id="reference-query" name="q" defaultValue={query} /><button type="submit">Search</button></form>
    <div className="learning-columns"><section aria-label="Reference entries">
      {!results.length ? <p>No matching entries.</p> : <ul>{results.map(({ id, label, kind }) => <li key={id}>
        <Link aria-current={id === currentId ? 'page' : undefined} href={`/reference/${id}${suffix}`}>{label}</Link> <span className="capitalize">{kind}</span>
      </li>)}</ul>}
    </section>{children}</div>
  </>;
}
