import type { Client } from '@libsql/client';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getDbClient } from '../db';
import { hasLearningSession } from './session-auth';
import { initializeLearningStorage } from './storage';

/** Authorizes and opens storage for a server-side read, including partial page navigation. */
export async function withLearningCatalog<T>(read: (db: Client) => Promise<T>): Promise<T> {
  if (!hasLearningSession((await cookies()).get('netdrill_session')?.value)) redirect('/login');
  const db = getDbClient();
  try {
    await initializeLearningStorage(db);
    return await read(db);
  } finally {
    db.close();
  }
}
