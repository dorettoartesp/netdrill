import { expect, it } from 'vitest';
import { getDbClient } from '../src/lib/db';
import { initializeLearningStorage } from '../src/lib/learning/storage';
import { getLessonStatus, saveLessonStatus } from '../src/lib/learning/lesson-progress';

it('persists lesson completion without regressing on reopen, and rejects unknown IDs', async () => {
  const db = getDbClient(':memory:');
  try {
    await initializeLearningStorage(db);
    await db.execute("INSERT INTO learning_entities VALUES ('linux.lesson', 'lesson', 'linux', '{}', 'then', 'then')");
    expect(await saveLessonStatus(db, 'linux.missing', 'opened')).toBe(false);
    expect(await getLessonStatus(db, 'linux.lesson')).toBeNull();
    expect(await saveLessonStatus(db, 'linux.lesson', 'opened')).toBe(true);
    expect(await getLessonStatus(db, 'linux.lesson')).toBe('opened');
    expect(await saveLessonStatus(db, 'linux.lesson', 'completed')).toBe(true);
    expect(await saveLessonStatus(db, 'linux.lesson', 'opened')).toBe(true);
    expect(await getLessonStatus(db, 'linux.lesson')).toBe('completed');
  } finally {
    db.close();
  }
});
