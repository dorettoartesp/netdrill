import React from 'react';
import Link from 'next/link';
import type { Lesson } from '@/lib/learning/content';

/** Renders a lesson with public sections and links to its exercises. */
export function LessonView({ lesson, sections, exerciseLinks, prerequisites = [], progress }: {
  lesson: Lesson;
  sections: { id: string; label: string; content: React.ReactNode }[];
  exerciseLinks: { id: string; label: string }[];
  prerequisites?: { id: string; label: string }[];
  progress?: React.ReactNode;
}) {
  return <>
    <Link href="/learn">Back to Learn</Link>
    <h1>{lesson.title}</h1>
    <p className="capitalize">{lesson.difficulty}{lesson.estimatedMinutes ? ` · ${lesson.estimatedMinutes} minutes` : ''}</p>
    {exerciseLinks.length > 0 && <a href="#practice">Skip to practice</a>}
    <div className="learning-columns learning-lesson-columns"><nav aria-label="On this page"><h2>On this page</h2><ul><li><a href="#objectives">Learning objectives</a></li>{sections.map(({ id, label }) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}{exerciseLinks.length > 0 && <li><a href="#practice">Practice</a></li>}</ul></nav><div>
    <section id="objectives" aria-label="Learning objectives"><h2>Learning objectives</h2><ul>{lesson.objectives.map((objective) => <li key={objective}>{objective}</li>)}</ul></section>
    {prerequisites.length > 0 && <aside><p>Recommended preparation</p><ul>{prerequisites.map(({ id, label }) => <li key={id}><Link href={`/learn/${id}`}>{label}</Link></li>)}</ul></aside>}
    {sections.map(({ id, content }) => <section id={id} key={id}>{content}</section>)}
    {exerciseLinks.length > 0 && <section id="practice"><h2>Practice</h2><ul>{exerciseLinks.map(({ id, label }) => <li key={id}><Link href={`/practice?exercise=${id}`}>{label}</Link></li>)}</ul></section>}
    {progress}</div></div>
  </>;
}
