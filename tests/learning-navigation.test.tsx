import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { LearningHome } from '@/components/learning/LearningHome';

import LegacyLayout from '@/app/legacy/layout';
import { generateSessionToken } from '@/lib/auth';
import Home from '@/app/(learning)/page';
import ImportPage from '@/app/(learning)/import/page';

import LegacyHome from '@/app/legacy/page';
import LegacyImport from '@/app/legacy/import/page';
import LegacyManualEntry from '@/app/man/[cmd]/page';

const { cookies, redirect } = vi.hoisted(() => ({
  cookies: vi.fn(),
  redirect: vi.fn(() => { throw new Error('Redirect'); }),
}));

vi.mock('next/headers', () => ({ cookies }));
vi.mock('next/navigation', () => ({ redirect }));

const { getDbClient, withLearningCatalog } = vi.hoisted(() => ({
  getDbClient: vi.fn(),
  withLearningCatalog: vi.fn(),
}));
vi.mock('@/lib/db', () => ({ getDbClient }));
vi.mock('@/lib/learning/learner-catalog', () => ({ withLearningCatalog }));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it('offers direct navigation and seed guidance in an empty catalog', () => {
  const html = renderToStaticMarkup(<LearningHome recommendation={null} />);
  for (const path of ['learn', 'practice', 'review', 'reference', 'import']) expect(html).toContain('href="/' + path + '"');
  expect(html).toContain('db:seed-learning');
});

it('keeps curriculum navigation available alongside a recommendation', () => {
  const recommendation = {
    id: 'linux.socket-inspection',
    title: 'Socket inspection',
    reason: 'Continue with socket inspection.',
    prerequisites: [],
  };
  const html = renderToStaticMarkup(<LearningHome recommendation={recommendation} />);
  expect(html).toContain('href="/learn/linux.socket-inspection"');
  expect(html).toContain('href="/learn"');
});

it.each([undefined, 'invalid', 'expired'])('redirects legacy requests with session %s', async session => {
  vi.stubEnv('SESSION_SECRET', 'test-only');
  const value = session === 'expired' ? generateSessionToken(undefined, -1) : session;
  cookies.mockReturnValue({ get: () => value === undefined ? undefined : { value } });
  await expect(LegacyLayout({ children: null })).rejects.toThrow('Redirect');
  expect(redirect).toHaveBeenCalledWith('/login');
});

it('renders legacy content for a valid signed session', async () => {
  vi.stubEnv('SESSION_SECRET', 'test-only');
  const get = vi.fn(() => ({ value: generateSessionToken() }));
  cookies.mockReturnValue({ get });
  expect(await LegacyLayout({ children: 'Legacy content' })).toBe('Legacy content');
  expect(get).toHaveBeenCalledWith('netdrill_session');
  expect(redirect).not.toHaveBeenCalled();
});

it('authenticates a legacy bookmark before redirecting without opening learning storage', async () => {
  const searchParams = { topics: 'linux,git', duration: '5' };
  cookies.mockReturnValue({ get: () => ({ value: 'invalid' }) });
  await expect(Home({ searchParams: Promise.resolve(searchParams) })).rejects.toThrow('Redirect');
  expect(redirect).toHaveBeenLastCalledWith('/login');
  expect(withLearningCatalog).not.toHaveBeenCalled();

  cookies.mockReturnValue({ get: () => ({ value: generateSessionToken() }) });
  await expect(Home({ searchParams: Promise.resolve(searchParams) })).rejects.toThrow('Redirect');
  expect(redirect).toHaveBeenLastCalledWith('/legacy?topics=linux%2Cgit&duration=5');
  expect(withLearningCatalog).not.toHaveBeenCalled();
});

it('authenticates the import page independently of its layout', async () => {
  cookies.mockReturnValue({ get: () => ({ value: 'invalid' }) });
  await expect(ImportPage()).rejects.toThrow('Redirect');
  expect(redirect).toHaveBeenCalledWith('/login');

  cookies.mockReturnValue({ get: () => ({ value: generateSessionToken() }) });
  expect(renderToStaticMarkup(await ImportPage())).toContain('Import content');
});

it('authenticates legacy page requests before reading storage or rendering authoring tools', async () => {
  cookies.mockReturnValue({ get: () => ({ value: 'invalid' }) });
  await expect(LegacyHome({ searchParams: Promise.resolve({ topics: 'linux' }) })).rejects.toThrow('Redirect');
  await expect(LegacyImport()).rejects.toThrow('Redirect');
  expect(redirect).toHaveBeenCalledTimes(2);
  expect(redirect).toHaveBeenLastCalledWith('/login');
  expect(getDbClient).not.toHaveBeenCalled();
});

it.each([undefined, 'invalid'])('requires a signed session before loading a dotted legacy manual entry (%s)', async value => {
  cookies.mockReturnValue({ get: () => value === undefined ? undefined : { value } });
  await expect(LegacyManualEntry({ params: Promise.resolve({ cmd: 'linux.ss' }) })).rejects.toThrow('Redirect');
  expect(redirect).toHaveBeenCalledWith('/login');
  expect(getDbClient).not.toHaveBeenCalled();
});
