import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getDbClient } from '../src/lib/db';
import { generateSessionToken } from '../src/lib/auth';
import { initializeLearningStorage } from '../src/lib/learning/storage';
import { middleware } from '../src/middleware';
import LessonPage from '../src/app/(learning)/learn/[id]/page';
import { POST } from '../src/app/api/learning/lesson-progress/route';

const mocks = vi.hoisted(() => ({ token: undefined as string | undefined, open: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: () => ({ get: () => ({ value: mocks.token }) }) }));
vi.mock('../src/lib/db', { spy: true });
const lessonId = 'linux.private-check';
const db = getDbClient(':memory:');

beforeAll(async () => {
  await initializeLearningStorage(db);
  const lesson = { title: 'Advanced lesson', id: lessonId, difficulty: 'advanced', objectives: ['Inspect a socket.'],
    prerequisiteIds: ['linux.unmet'], sections: [{ type: 'text', text: 'Read the lesson.' }], exerciseIds: ['linux.private'] };
  await db.batch([
    { sql: 'INSERT INTO learning_entities VALUES (?, ?, ?, ?, ?, ?)', args: [lessonId, 'lesson', 'linux', JSON.stringify(lesson), 'then', 'then'] },
    { sql: 'INSERT INTO learning_entities VALUES (?, ?, ?, ?, ?, ?)', args: ['linux.private', 'exercise', 'linux', '{"canonical":"PRIVATE-ANSWER-SENTINEL"}', 'then', 'then'] },
  ]);
  vi.mocked(getDbClient).mockImplementation(() => {
    mocks.open();
    return new Proxy(db, { get(client, key) {
      if (key === 'close') return () => {};
      const value = Reflect.get(client, key, client);
      return typeof value === 'function' ? value.bind(client) : value;
    } });
  });
});
afterAll(() => { db.close(); });

function request(token?: string, id = lessonId, status = 'completed') {
  return new NextRequest('http://localhost/api/learning/lesson-progress', {
    method: 'POST', headers: token ? { cookie: `netdrill_session=${token}` } : undefined,
    body: JSON.stringify({ lessonId: id, status }),
  });
}

it('protects dotted page paths and rejects missing or forged sessions before reading', async () => {
  mocks.open.mockClear();
  expect(middleware(new NextRequest(`http://localhost/learn/${lessonId}`)).headers.get('location')).toContain('/login');
  expect((await POST(request())).status).toBe(401);
  expect((await POST(request('forged'))).status).toBe(401);
  for (const token of [undefined, 'forged']) {
    mocks.token = token;
    await expect(LessonPage({ params: Promise.resolve({ id: lessonId }), searchParams: Promise.resolve({}) })).rejects.toThrow('NEXT_REDIRECT');
  }
  expect(mocks.open).not.toHaveBeenCalled();
});

it('renders a dotted advanced lesson without private answers and persists completion after reload', async () => {
  mocks.token = generateSessionToken();
  expect((await POST(request(mocks.token, 'linux.missing'))).status).toBe(404);
  expect((await POST(request(mocks.token, lessonId, 'invalid'))).status).toBe(400);
  expect((await POST(request(mocks.token))).status).toBe(200);
  const html = renderToStaticMarkup(await LessonPage({ params: Promise.resolve({ id: lessonId }), searchParams: Promise.resolve({}) }));
  expect(html).toContain('Advanced lesson');
  expect(html).toContain('/practice?exercise=linux.private');
  expect(html).toContain('Lesson completed.');
  expect(html).not.toContain('PRIVATE-ANSWER-SENTINEL');
});
