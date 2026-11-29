import { NextRequest } from 'next/server';
import { toPublicExercise } from '@/lib/learning/assessment';
import { AttemptError, readExercise } from '@/lib/learning/attempts';
import { attemptResponse, exerciseIdSchema } from '@/lib/learning/attempt-http';

/** Returns a blind exercise preview; guided content requires a recorded guided attempt. */
export async function GET(request: NextRequest, { params: routeParams }: { params: Promise<{ id: string }> }) {
  const params = await routeParams;
  return attemptResponse(request, async (db) => {
    if (!exerciseIdSchema.safeParse(params.id).success) throw new AttemptError(400, 'Provide a valid exercise identifier.');
    return toPublicExercise(await readExercise(db, params.id, 'practice'), 'practice');
  });
}
