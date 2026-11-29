import { NextRequest, NextResponse } from 'next/server';
import type { Client } from '@libsql/client';
import { z } from 'zod';
import { getDbClient } from '../db';
import { AttemptError } from './attempts';
import { hasLearningSession } from './session-auth';
import { initializeLearningStorage } from './storage';

/** Valid exercise identifier. */
export const exerciseIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}\.[a-z0-9][a-z0-9.-]{0,79}$/);

/** Study modes accepted by the learner routes. */
export const studyModeSchema = z.enum(['guided', 'practice', 'review']);

/** Runs an attempt operation with signed authentication and private response caching. */
export async function attemptResponse(request: NextRequest, run: (db: Client) => Promise<unknown>) {
  const headers = { 'Cache-Control': 'no-store' };
  if (!hasLearningSession(request.cookies.get('netdrill_session')?.value)) {
    return NextResponse.json({ message: 'A valid session is required.' }, { status: 401, headers });
  }
  try {
    const db = getDbClient();
    try {
      await initializeLearningStorage(db);
      return NextResponse.json(await run(db), { headers });
    } finally { db.close(); }
  } catch (error) {
    const status = error instanceof AttemptError ? error.status : 500;
    const message = error instanceof AttemptError ? error.message : 'The request could not be completed. Try again.';
    return NextResponse.json({ message }, { status, headers });
  }
}
