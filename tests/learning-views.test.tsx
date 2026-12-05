import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import pilot from '../content/v2/linux-networking.json';
import { parseLearningPack } from '../src/lib/learning/content';
import { CommandAnatomy } from '../src/components/learning/CommandAnatomy';
import { CurriculumView } from '../src/components/learning/CurriculumView';
import { LessonView } from '../src/components/learning/LessonView';
import { ReferenceView } from '../src/components/learning/ReferenceView';

const parsed = parseLearningPack(pilot);
if (!parsed.ok) throw new Error('Invalid pilot');
const { commands, lessons, modules, topic } = parsed.pack;

describe('learning views', () => {
  it('lists lessons in position order and does not gate advanced navigation', () => {
    const advanced = { ...lessons[0], id: 'linux.advanced', title: 'Advanced sockets', difficulty: 'advanced' as const, position: 1, prerequisiteIds: ['linux.missing'] };
    const html = renderToStaticMarkup(<CurriculumView modules={modules} lessons={[advanced, lessons[0]]} topics={[topic]} />);
    expect(html).toContain('href="/learn/linux.advanced"');
    expect(html.indexOf(lessons[0].title)).toBeLessThan(html.indexOf(advanced.title));
  });
  it('explains options and identifies simulated results', () => {
    const command = commands[0];
    const html = renderToStaticMarkup(<CommandAnatomy command={command} />);
    for (const part of [...command.flags[0].forms, command.flags[0].purpose, command.flags[0].defaultBehavior, 'Simulated output'])
      expect(html).toContain(part);
  });
  it('shows only authored navigation text and exercise IDs in practice links', () => {
    const html = renderToStaticMarkup(<LessonView lesson={lessons[0]} sections={[]} exerciseLinks={[{ id: 'linux.recall', label: 'Command recall' }]} />);
    expect(html).toContain('href="/practice?exercise=linux.recall"');
    expect(html).not.toContain('canonical');
  });
  it('links reference results and handles an empty query result', () => {
    const target = { id: commands[0].id, label: commands[0].name, kind: 'command' as const };
    expect(renderToStaticMarkup(<ReferenceView query="ss" results={[target]} />)).toContain('href="/reference/linux.ss?q=ss"');
    expect(renderToStaticMarkup(<ReferenceView query="missing" results={[]} />)).toContain('No matching entries');
  });
});

it('renders a lesson contents link, a reason to start, and a current reference link', () => {
  expect(renderToStaticMarkup(<LessonView lesson={lessons[0]} sections={[]} exerciseLinks={[]} />)).toContain('On this page');
  expect(renderToStaticMarkup(<CurriculumView topics={[topic]} modules={modules} lessons={lessons} recommendation={lessons[0]} />)).toContain('Recommended starting point');
  expect(renderToStaticMarkup(<ReferenceView query="" results={[{ id: 'linux.ss', label: 'ss', kind: 'command' }]} currentId="linux.ss" />)).toContain('aria-current="page"');
});

it('offers a deep link to the recommended lesson’s advanced example', () => {
  const html = renderToStaticMarkup(<CurriculumView topics={[topic]} modules={modules} lessons={lessons}
    recommendation={lessons[0]} advancedExample={{ label: 'Inspect state', key: 'linux.ss:established' }} />);
  expect(html).toContain('?example=linux.ss%3Aestablished#worked-examples');
  expect(html).toContain('Inspect state');
});

it('scopes the curriculum to a selected module and exposes expandable navigation', () => {
  const otherModule = modules.find(module => module.id !== lessons[0].moduleId)!;
  const html = renderToStaticMarkup(<CurriculumView topics={[topic]} modules={modules} lessons={lessons}
    selectedTopic={topic.slug} selectedModule={otherModule.id} completedIds={[lessons[0].id]} />);
  expect(html).toContain('aria-label="Curriculum"');
  expect(html).toContain('<details');
  expect(html).toContain('aria-label="Selected module"');
  expect(html).toContain('aria-current="page"');
  expect(html).toContain('/practice?scope=');
  expect(html).toContain('/review?topic=');
});
