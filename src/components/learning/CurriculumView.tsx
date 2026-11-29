import React from 'react';
import Link from 'next/link';
import type { LearningPack, Lesson } from '@/lib/learning/content';

/** Displays the authored curriculum without restricting lesson selection. */
export function CurriculumView({ topics, modules, lessons, recommendation, advancedExample }: {
  topics: LearningPack['topic'][];
  modules: LearningPack['modules'];
  lessons: Lesson[];
  recommendation?: Lesson;
  advancedExample?: { label: string; key: string };
}) {
  return <div className="learning-dashboard">
    <h1>Learn</h1>
    <p>Build practical command-line skills through concepts, worked examples, and practice.</p>
    <div className="learning-columns learning-dashboard-columns"><div>{recommendation && <section aria-label="Recommended lesson"><h2>{recommendation.title}</h2><p>Recommended starting point: {recommendation.objectives[0]}</p><Link href={`/learn/${recommendation.id}`}>Start lesson</Link>{advancedExample && <aside><h3>Advanced example</h3><Link href={`/learn/${recommendation.id}?example=${encodeURIComponent(advancedExample.key)}#worked-examples`}>{advancedExample.label}</Link></aside>}</section>}
    {!modules.length && <p>No lessons are available.</p>}
    {topics.map((topic) => <section key={topic.slug}>
      <h2>{topic.title}</h2><p>{topic.description}</p>
      {modules.filter((module) => module.id.startsWith(`${topic.slug}.`)).sort((a, b) => a.position - b.position).map((module) => <article key={module.id}>
        <h3>{module.title}</h3><p>{module.description}</p>
        <ul>{lessons.filter((lesson) => lesson.moduleId === module.id).sort((a, b) => a.position - b.position).map((lesson) => <li key={lesson.id}>
          <Link href={`/learn/${lesson.id}`}>{lesson.title}</Link> <span className="capitalize">{lesson.difficulty}</span>{lesson.estimatedMinutes && <span> · {lesson.estimatedMinutes} minutes</span>}
        </li>)}</ul>
      </article>)}
    </section>)}
    </div><aside><h2>Technical reference</h2><p>Look up commands, options, arguments, concepts, or procedures.</p><Link href="/reference">Browse the reference</Link></aside></div>
  </div>;
}
