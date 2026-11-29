import { BodyTooLarge, readBoundedJson } from '@/lib/learning/json-body';
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { applyAttemptAction, AttemptError, getAttempt, startAttempt } from '@/lib/learning/attempts';
import { attemptResponse, exerciseIdSchema, studyModeSchema } from '@/lib/learning/attempt-http';

const response = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), text: z.string().max(16000) }),
  z.strictObject({ type: z.literal('choice'), optionId: z.string().min(1).max(80) }),
]);
const action = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('submit'), response }),
  z.strictObject({ type: z.literal('hint') }),
  z.strictObject({ type: z.literal('reveal') }),
  z.strictObject({ type: z.literal('finish-no-recall') }),
  z.strictObject({ type: z.literal('self-assess') }),
]);
const requestBody = z.discriminatedUnion('operation', [
  z.strictObject({ operation: z.literal('start'), exerciseId: exerciseIdSchema, mode: studyModeSchema }),
  z.strictObject({ operation: z.literal('action'), attemptId: z.uuid(), actionId: z.uuid(), expectedVersion: z.number().int().nonnegative(), action }),
]);

/** Loads a committed attempt for the signed learner. */
export function GET(request: NextRequest) {
  return attemptResponse(request, async (db) => {
    const id = z.uuid().safeParse(request.nextUrl.searchParams.get('id'));
    if (!id.success) throw new AttemptError(400, 'Provide a valid attempt identifier.');
    return getAttempt(db, id.data);
  });
}

/** Starts an attempt or commits a strictly validated idempotent action. */
export function POST(request: NextRequest) {
  return attemptResponse(request, async (db) => {
    let body: unknown;
    try { body = await readBoundedJson(request, 100000); }
    catch (error) {
      if (error instanceof BodyTooLarge) throw new AttemptError(413, 'The response is too long.');
      throw new AttemptError(400, 'Provide a valid attempt request.');
    }
    const parsed = requestBody.safeParse(body);
    if (!parsed.success) throw new AttemptError(400, 'Provide a valid attempt request.');
    const now = new Date();
    return parsed.data.operation === 'start' ? startAttempt(db, { ...parsed.data, now }) : applyAttemptAction(db, { ...parsed.data, now });
  });
}
