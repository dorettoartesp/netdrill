import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { middleware } from '../src/middleware';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { generateSessionToken } from '../src/lib/auth';
import { GET, POST } from '../src/app/api/learning/import/route';
import { learningPackFixture } from './fixtures/learning';

const secret = 'unit-test-session-signing-value';
let directory: string;
let database: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'netdrill-import-api-'));
  database = join(directory, 'catalog.db');
  vi.stubEnv('TURSO_DATABASE_URL', `file:${database}`);
  vi.stubEnv('SESSION_SECRET', secret);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

/** Makes a request carrying an authenticated session by default. */
function request(path: string, body?: BodyInit, token = generateSessionToken(secret), headers = {}) {
  const init = {
    method: body === undefined ? 'GET' : 'POST',
    body, duplex: 'half' as const,
    headers: { ...headers, ...(token && { cookie: `netdrill_session=${token}` }) },
  };
  return new NextRequest(`https://netdrill.test/api/learning/import${path}`, init);
}

it.each(['', 'forged', generateSessionToken(secret, -1)])('requires a signed, unexpired session before IO (%s)', async (token) => {
  const post = request('', 'not JSON', token);
  expect((await POST(post)).status).toBe(401);
  expect(post.bodyUsed).toBe(false);
  expect(middleware(post).headers.get('location')).toBeNull();
  expect((await GET(request('?topic=linux', undefined, token))).status).toBe(401);
  expect(existsSync(database)).toBe(false);
});

it('requires an explicitly configured production secret', async () => {
  vi.stubEnv('SESSION_SECRET', undefined);
  const fallback = generateSessionToken();
  vi.stubEnv('NODE_ENV', 'production');
  expect(() => generateSessionToken()).toThrow('Session signing is not configured.');
  expect((await POST(request('', '{}', fallback))).status).toBe(401);
  expect((await GET(request('?topic=linux', undefined, fallback))).status).toBe(401);
});

it.each(['', 'not JSON'])('rejects empty or malformed JSON (%s)', async (input) => {
  const response = await POST(request('', input));
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ ok: false, issues: [{ code: 'invalid-json' }] });
  expect(existsSync(database)).toBe(false);
});

it.each([{}, { 'content-length': '1' }, { 'content-length': String(3 * 1024 * 1024) }])(
  'enforces the 2 MiB byte limit as the body is streamed (%j)', async (headers) => {
    const chunk = new Uint8Array(1024 * 1024);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.enqueue(new Uint8Array(1));
        controller.close();
      },
    });
    const response = await POST(request('', body, generateSessionToken(secret), headers));
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ ok: false, issues: [{ code: 'body-too-large' }] });
    expect(existsSync(database)).toBe(false);
  },
);

it('returns structured dry-run and import results and authenticated content export', async () => {
  const body = JSON.stringify(learningPackFixture());
  const preview = await POST(request('?dryRun=true', body));
  expect(preview.status).toBe(200);
  expect(await preview.json()).toMatchObject({ ok: true, dryRun: true, summary: { created: 9 }, warnings: expect.any(Array) });
  expect(existsSync(database)).toBe(false);
  expect((await POST(request('', body))).status).toBe(200);
  const exported = await GET(request('?topic=linux'));
  expect(exported.status).toBe(200);
  expect(exported.headers.get('cache-control')).toBe('no-store');
  expect(await exported.json()).toMatchObject({ format: 'netdrill.pack/v2', topic: { slug: 'linux' } });
  expect((await GET(request('?topic=missing'))).status).toBe(404);
  expect((await GET(request(''))).status).toBe(400);
});

it('returns validation issues without initializing storage', async () => {
  const fixture = learningPackFixture();
  fixture.commands = [];
  const result = await POST(request('', JSON.stringify(fixture)));
  expect(result.status).toBe(400);
  expect(await result.json()).toMatchObject({ ok: false, issues: expect.arrayContaining([
    expect.objectContaining({ code: 'unknown-reference' }),
  ]) });
});

it('accepts JSON at the inclusive limit when a UTF-8 character spans chunks', async () => {
  const fixture = learningPackFixture();
  fixture.topic.title = 'Linux Référence';
  const json = new TextEncoder().encode(JSON.stringify(fixture));
  const split = json.indexOf(0xc3) + 1;
  const padding = new Uint8Array(2 * 1024 * 1024 - json.length).fill(0x20);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(json.subarray(0, split));
      controller.enqueue(json.subarray(split));
      controller.enqueue(padding);
      controller.close();
    },
  });
  const response = await POST(request('', body));
  expect(response.status).toBe(200);
  const exported = await GET(request('?topic=linux'));
  expect(await exported.json()).toMatchObject({ topic: { title: 'Linux Référence' } });
});

it('keeps underlying storage errors out of API responses', async () => {
  vi.stubEnv('TURSO_DATABASE_URL', 'unrecognized-test-scheme://test-database');
  const result = await POST(request('', JSON.stringify(learningPackFixture())));
  expect(result.status).toBe(500);
  expect(await result.json()).toEqual({
    ok: false, issues: [{ path: '', code: 'storage-failure', message: 'The import could not be completed. Try again.' }],
  });
  expect((await GET(request('?topic=linux'))).status).toBe(500);
});

it('does not create a database file when reading from a fresh local file URL with options', async () => {
  vi.stubEnv('TURSO_DATABASE_URL', `file://${database}?tls=1`);
  expect((await GET(request('?topic=linux'))).status).toBe(404);
  expect((await POST(request('?dryRun=true', JSON.stringify(learningPackFixture())))).status).toBe(200);
  expect(existsSync(database)).toBe(false);
});
