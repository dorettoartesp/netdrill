import React from 'react';
import Link from 'next/link';
import type { LearningPack, Lesson } from '@/lib/learning/content';

/** Returns the authored order with a stable tie-breaker. */
function byPosition(a: { position: number; id: string }, b: { position: number; id: string }) {
  return a.position - b.position || a.id.localeCompare(b.id);
}

/** Constructs a curriculum URL from validated identifiers. */
function curriculumHref(topic: string, module?: string) {
  const query = new URLSearchParams({ topic });
  if (module) query.set('module', module);
  return '/learn?' + query.toString();
}

/** Displays an expandable curriculum and the selected module without gating lesson access. */
export function CurriculumView({ topics, modules, lessons, recommendation, advancedExample, selectedTopic, selectedModule, completedIds = [], query = '' }: {
  topics: LearningPack['topic'][];
  modules: LearningPack['modules'];
  lessons: Lesson[];
  recommendation?: Lesson;
  advancedExample?: { label: string; key: string };
  selectedTopic?: string;
  selectedModule?: string;
  completedIds?: string[];
  query?: string;
}) {
  const topic = topics.find(item => item.slug === selectedTopic) ?? topics[0];
  const topicModules = modules.filter(item => item.id.startsWith(`${topic?.slug}.`)).sort(byPosition);
  const activeModule = topicModules.find(item => item.id === selectedModule) ?? topicModules[0];
  const moduleLessons = (id: string) => lessons.filter(item => item.moduleId === id).sort(byPosition);
  const visibleLessons = activeModule ? moduleLessons(activeModule.id) : [];
  const completed = new Set(completedIds);
  const term = query.trim().toLowerCase();
  const matches = (...values: string[]) => values.some(value => value.toLowerCase().includes(term));
  const tree = topics.flatMap(item => {
    const children = modules.filter(child => child.id.startsWith(`${item.slug}.`)).sort(byPosition);
    const visible = children.filter(child => matches(item.title, child.title) || moduleLessons(child.id).some(lesson => matches(lesson.title)));
    return matches(item.title) || visible.length ? [{ item, children, visible }] : [];
  });
  return <div className="learning-dashboard">
    <h1>Learn</h1>
    <div className="learning-curriculum">
      <nav aria-label="Curriculum" className="learning-curriculum-nav">
        <h2>Curriculum</h2>
        <form action="/learn" role="search">
          {topic && <input type="hidden" name="topic" value={topic.slug} />}
          {activeModule && <input type="hidden" name="module" value={activeModule.id} />}
          <label htmlFor="curriculum-query">Search curriculum</label>
          <input id="curriculum-query" name="q" type="search" defaultValue={query} />
          <button type="submit">Search</button>
          {term && <Link href={topic ? curriculumHref(topic.slug, activeModule?.id) : '/learn'}>Clear search</Link>}
        </form>
        {!tree.length && <p>No matching topics or lessons.</p>}
        {tree.map(({ item, children, visible }) => {
          const all = children.flatMap(child => moduleLessons(child.id));
          return <details key={item.slug} open={!!term || item.slug === topic?.slug}>
            <summary>{item.title}<span className="learning-curriculum-count">{all.filter(lesson => completed.has(lesson.id)).length}/{all.length}</span></summary>
            <div className="learning-curriculum-branch">
              {visible.map(child => {
                const entries = moduleLessons(child.id);
                return <details key={child.id} open={!!term || child.id === activeModule?.id}>
                  <summary>{child.title}<span className="learning-curriculum-count">{entries.filter(lesson => completed.has(lesson.id)).length}/{entries.length}</span></summary>
                  <div className="learning-curriculum-branch">
                    <Link aria-current={child.id === activeModule?.id ? 'page' : undefined} href={curriculumHref(item.slug, child.id)}>Module overview</Link>
                    <ul>{entries.filter(lesson => matches(item.title, child.title, lesson.title)).map(lesson => <li key={lesson.id}>
                      <Link href={`/learn/${lesson.id}`}>{lesson.title}</Link>
                      {completed.has(lesson.id) && <span className="learning-curriculum-status">Completed</span>}
                    </li>)}</ul>
                  </div>
                </details>;
              })}
            </div>
          </details>;
        })}
      </nav>
      <div>
        {!activeModule || !topic ? <p>No lessons are available.</p> : <section aria-label="Selected module">
          <nav aria-label="Breadcrumb" className="learning-curriculum-breadcrumb">
            <Link href="/learn">Learn</Link><span aria-hidden="true">/</span>
            <Link href={curriculumHref(topic.slug)}>{topic.title}</Link><span aria-hidden="true">/</span>
            <span aria-current="page">{activeModule.title}</span>
          </nav>
          <h2>{activeModule.title}</h2>
          <p>{activeModule.description}</p>
          <p>{visibleLessons.filter(lesson => completed.has(lesson.id)).length} of {visibleLessons.length} lessons completed</p>
          <div className="learning-curriculum-actions">
            <Link href={`/practice?scope=${encodeURIComponent(activeModule.id)}`}>Practice module</Link>
            <Link href={`/review?topic=${encodeURIComponent(topic.slug)}`}>Review topic</Link>
            <Link href={`/reference?topic=${encodeURIComponent(topic.slug)}`}>Technical reference</Link>
          </div>
          {recommendation && recommendation.moduleId === activeModule.id && <section aria-label="Recommended lesson">
            <h3>{recommendation.title}</h3><p>Recommended starting point: {recommendation.objectives[0]}</p>
            <Link href={`/learn/${recommendation.id}`}>Start lesson</Link>
            {advancedExample && <aside><h4>Advanced example</h4><Link href={`/learn/${recommendation.id}?example=${encodeURIComponent(advancedExample.key)}#worked-examples`}>{advancedExample.label}</Link></aside>}
          </section>}
          <h3>Lessons in this module</h3>
          {visibleLessons.length ? <ul className="learning-curriculum-lessons">{visibleLessons.map(lesson => <li key={lesson.id}>
            <Link href={`/learn/${lesson.id}`}>{lesson.title}</Link>
            <div className="learning-curriculum-status"><span className="capitalize">{lesson.difficulty}</span>{lesson.estimatedMinutes && <span> · {lesson.estimatedMinutes} minutes</span>}<span> · {completed.has(lesson.id) ? 'Completed' : 'Not completed'}</span></div>
            <Link href={`/practice?scope=${encodeURIComponent(lesson.id)}`}>Practice lesson</Link>
          </li>)}</ul> : <p>No lessons in this module.</p>}
        </section>}
      </div>
    </div>
  </div>;
}
