import { NextRequest, NextResponse } from 'next/server';
import { getDbClient } from '@/lib/db';
import { initializeLearningStorage } from '@/lib/learning/storage';
import { saveLessonStatus } from '@/lib/learning/lesson-progress';
import { hasLearningSession } from '@/lib/learning/session-auth';

/** Persists progress for an authenticated session and an authored lesson. */
export async function POST(request: NextRequest) {
  if (!hasLearningSession(request.cookies.get('netdrill_session')?.value)) {
    return NextResponse.json({ message: 'A valid session is required.' }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const { lessonId, status } = body ?? {};
  if (typeof lessonId !== 'string' || !/^[a-z0-9][a-z0-9-]{0,39}\.[a-z0-9][a-z0-9.-]{0,79}$/.test(lessonId) ||
      (status !== 'opened' && status !== 'completed')) {
    return NextResponse.json({ message: 'Provide a valid lesson and status.' }, { status: 400 });
  }
  try {
    const db = getDbClient();
    try {
      await initializeLearningStorage(db);
      return await saveLessonStatus(db, lessonId, status)
        ? NextResponse.json({ ok: true })
        : NextResponse.json({ message: 'Lesson unavailable.' }, { status: 404 });
    } finally {
      db.close();
    }
  } catch {
    return NextResponse.json({ message: 'Progress could not be saved. Try again.' }, { status: 500 });
  }
}
