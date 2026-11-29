import { generateSessionToken } from '@/lib/auth';
import { afterEach, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { NextRequest } from 'next/server';
import { expect, it } from 'vitest';
import { POST } from '@/app/api/learning/attempts/route';

let directory: string;
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'netdrill-attempt-api-'));
  vi.stubEnv('TURSO_DATABASE_URL', 'file:' + join(directory, 'api.db'));
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

it('requires authentication before opening storage', async () => {
  const request = new NextRequest('http://localhost/api/learning/attempts', { method: 'POST', body: '{}' });
  expect((await POST(request)).status).toBe(401);
});

it('rejects an oversized body even without Content-Length', async () => {
  const request = new NextRequest('http://localhost/api/learning/attempts', {
    method: 'POST', body: 'é'.repeat(60000),
    headers: { cookie: `netdrill_session=${generateSessionToken()}` },
  });
  expect((await POST(request)).status).toBe(413);
});

it('rejects a client grade on the start request', async () => {
  const request = new NextRequest('http://localhost/api/learning/attempts', {
    method: 'POST', body: JSON.stringify({ operation: 'start', exerciseId: 'linux.recall-listeners', mode: 'review', grade: 5 }),
    headers: { cookie: `netdrill_session=${generateSessionToken()}` },
  });
  expect((await POST(request)).status).toBe(400);
});
