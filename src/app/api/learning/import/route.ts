import { statSync } from 'node:fs';
import { NextRequest, NextResponse } from 'next/server';
import { isValidSessionToken } from '@/lib/auth';
import { getDbClient } from '@/lib/db';
import { exportLearningPack, importLearningPack, LearningTopicNotFound } from '@/lib/learning/import';

export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const RESPONSE_HEADERS = { 'Cache-Control': 'no-store' };

/** Formats a route-level issue for the authoring client. */
function failure(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, issues: [{ path: '', code, message }] }, { status, headers: RESPONSE_HEADERS });
}

/** Checks the signed authoring session before reading a body or opening storage. */
function isAuthenticated(request: NextRequest): boolean {
  const secret = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production' && !secret?.trim()) return false;
  return isValidSessionToken(request.cookies.get('netdrill_session')?.value ?? '', secret);
}

/** Avoids creating a local database file for previews and exports on a fresh workstation. */
function readCatalogClient() {
  const url = process.env.TURSO_DATABASE_URL || 'file:local.db';
  const local = /^file:(?:\/\/([^/?#]*))?([^?#]+)(?:\?[^#]*)?$/i.exec(url);
  if (local && (!local[1] || local[1].toLowerCase() === 'localhost')) {
    const path = decodeURIComponent(local[2]);
    if (path !== ':memory:' && !statSync(path, { throwIfNoEntry: false })) return getDbClient(':memory:');
  }
  return getDbClient();
}

/** Signals that the request exceeds the authoring body limit. */
class BodyTooLarge extends Error {}

/** Reads an entire UTF-8 JSON value while enforcing the limit as each chunk arrives. */
async function readPack(request: NextRequest): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Missing JSON body.');

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let length = 0;
    let text = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY_BYTES) throw new BodyTooLarge();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

/**
 * Validates or imports a v2 authoring pack. Use `?dryRun=true` for a read-only preview.
 *
 * @param request - Authenticated request with up to 2 MiB of UTF-8 JSON.
 * @returns Import counts and warnings or structured issues.
 */
export async function POST(request: NextRequest) {
  if (!isAuthenticated(request)) return failure('unauthenticated', 'A valid session is required.', 401);

  let raw: unknown;
  try {
    raw = await readPack(request);
  } catch (error) {
    if (error instanceof BodyTooLarge) return failure('body-too-large', 'The request exceeds the 2 MiB limit.', 413);
    return failure('invalid-json', 'The request must contain valid JSON.', 400);
  }

  try {
    const dryRun = request.nextUrl.searchParams.get('dryRun') === 'true';
    const db = dryRun ? readCatalogClient() : getDbClient();
    try {
      const result = await importLearningPack(db, raw, { dryRun });
      const status = result.ok ? 200 : result.issues[0]?.code === 'storage-failure' ? 500 : 400;
      return NextResponse.json(result, { status, headers: RESPONSE_HEADERS });
    } finally {
      db.close();
    }
  } catch {
    return failure('storage-failure', 'The import could not be completed. Try again.', 500);
  }
}

/**
 * Exports the authored learning pack selected by the `topic` query parameter.
 *
 * @param request - Authenticated request with an exact topic slug.
 * @returns The authored pack or structured issues.
 */
export async function GET(request: NextRequest) {
  if (!isAuthenticated(request)) return failure('unauthenticated', 'A valid session is required.', 401);

  const topic = request.nextUrl.searchParams.get('topic');
  if (!topic || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(topic)) {
    return failure('invalid-topic', 'Provide a valid topic slug.', 400);
  }

  try {
    const db = readCatalogClient();
    try {
      const pack = await exportLearningPack(db, topic);
      return NextResponse.json(pack, { headers: RESPONSE_HEADERS });
    } finally {
      db.close();
    }
  } catch (error) {
    if (error instanceof LearningTopicNotFound) return failure('unknown-topic', 'The requested topic does not exist.', 404);
    return failure('storage-failure', 'The export could not be completed. Try again.', 500);
  }
}
