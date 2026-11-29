import { randomUUID } from 'node:crypto';
import type { Client, Transaction } from '@libsql/client';
import { calculateSM2 } from '../sm2';
import { assessExercise, isExerciseModeAllowed, toPublicExercise, type AssessmentResult, type ExerciseResponse, type PublicExercise, type StudyMode } from './assessment';
import type { Exercise } from './content';
import { gradeRecall, type RecallEvidence } from './grading';

/** Public learner state, including only previously earned feedback. */
export interface AttemptSnapshot {
  id: string;
  version: number;
  exercise: PublicExercise;
  completed: boolean;
  feedback?: string;
  hint?: string;
  revealed?: string;
  rubric?: string[];
}

/** Learner intents; grades and assessment evidence are produced on the server. */
export type AttemptAction =
  | { type: 'submit'; response: ExerciseResponse }
  | { type: 'hint' | 'reveal' | 'self-assess' | 'finish-no-recall' };

/** Signals a modeled rejection with a safe public message. */
export class AttemptError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

/** Stores one replay result per accepted action in a bounded attempt. */
interface AttemptState {
  snapshot: AttemptSnapshot;
  receipts: Record<string, AttemptSnapshot>;
  reviewCycle: string | null;
}

type Reader = Pick<Transaction, 'execute'>;

/** Fetches one authored exercise by ID. */
export async function readExercise(db: Reader, exerciseId: string, mode: StudyMode): Promise<Exercise> {
  const { rows } = await db.execute({ sql: "SELECT body FROM learning_entities WHERE id = ? AND kind = 'exercise'", args: [exerciseId] });
  if (!rows[0]) throw new AttemptError(404, 'Exercise unavailable.');
  const exercise = JSON.parse(String(rows[0].body)) as Exercise;
  if (!isExerciseModeAllowed(exercise.type, mode)) throw new AttemptError(400, 'This exercise requires guided mode.');
  return exercise;
}

/** Reopens the last committed public snapshot. */
export async function getAttempt(db: Reader, id: string): Promise<AttemptSnapshot> {
  const { rows } = await db.execute({ sql: 'SELECT state FROM learning_attempts WHERE attempt_id = ?', args: [id] });
  if (!rows[0]) throw new AttemptError(404, 'Attempt unavailable.');
  return (JSON.parse(String(rows[0].state)) as AttemptState).snapshot;
}

/** Starts an attempt before any reference material can be revealed. */
export async function startAttempt(db: Client, { exerciseId, mode, now }: { exerciseId: string; mode: StudyMode; now: Date }): Promise<AttemptSnapshot> {
  const tx = await db.transaction('write');
  try {
    const exercise = await readExercise(tx, exerciseId, mode);
    let reviewCycle: string | null = null;
    if (mode === 'review') {
      const { rows } = await tx.execute({ sql: 'SELECT due_at FROM learning_review_state WHERE exercise_id = ?', args: [exerciseId] });
      reviewCycle = rows[0] ? String(rows[0].due_at) : null;
      if (reviewCycle && reviewCycle > now.toISOString()) throw new AttemptError(409, 'This exercise is not due for review.');
    }
    const snapshot: AttemptSnapshot = { id: randomUUID(), version: 0, exercise: toPublicExercise(exercise, mode), completed: false };
    const evidence: RecallEvidence = { mode, completed: false, correct: false, unaidedErrors: 0, hintsUsed: 0, revealed: false, noRecall: false };
    const state: AttemptState = { snapshot, receipts: {}, reviewCycle };
    await tx.execute({
      sql: 'INSERT INTO learning_attempts (attempt_id, exercise_id, mode, state, evidence, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      args: [snapshot.id, exerciseId, mode, JSON.stringify(state), JSON.stringify(evidence), now.toISOString(), now.toISOString()],
    });
    await tx.commit();
    return snapshot;
  } finally { tx.close(); }
}

/** Describes the accepted response for the current exercise step. */
function revealAnswer(exercise: Exercise, stepId?: string): string {
  const answer = exercise.type === 'troubleshooting' ? exercise.steps.find(({ id }) => id === stepId)?.answer : exercise.answer;
  if (!answer) return exercise.explanation;
  if ('canonical' in answer) return answer.canonical;
  if (answer.kind === 'choice') return answer.options.find(({ id }) => id === answer.correctOptionId)?.text ?? exercise.explanation;
  return answer.rubric.join('\n');
}

/** Records an assessment while retaining only explicitly public fields. */
function recordAssessment(snapshot: AttemptSnapshot, exercise: Exercise, evidence: RecallEvidence, result: AssessmentResult) {
  if (result.status === 'self-assess') {
    evidence.selfAssessed = true;
    snapshot.rubric = result.rubric;
    return;
  }
  const correct = result.status === 'correct' || (result.status === 'scenario-continuation' && result.correct);
  if (!correct) evidence.unaidedErrors++;
  snapshot.feedback = result.feedback;
  if (result.status === 'scenario-continuation') {
    snapshot.exercise = { ...snapshot.exercise, response: result.step.response, step: result.step };
    return;
  }
  evidence.correct = correct;
  snapshot.completed = correct || exercise.type === 'troubleshooting' || evidence.unaidedErrors >= 3;
  if (snapshot.completed && !correct && exercise.type !== 'troubleshooting') snapshot.feedback = exercise.explanation;
}

/** Applies one permitted action to a public attempt and its private evidence. */
function advance(previous: AttemptSnapshot, exercise: Exercise, evidence: RecallEvidence, action: AttemptAction): AttemptSnapshot {
  const snapshot: AttemptSnapshot = { ...previous, version: previous.version + 1, feedback: undefined, hint: undefined };
  if (previous.rubric && action.type !== 'self-assess' && action.type !== 'finish-no-recall') throw new AttemptError(409, 'Complete the self-assessment first.');
  switch (action.type) {
    case 'hint': {
      const hint = exercise.hints[evidence.hintsUsed];
      if (!hint) throw new AttemptError(400, 'No more hints are available.');
      snapshot.hint = hint;
      evidence.hintsUsed++;
      break;
    }
    case 'reveal':
      evidence.revealed = true;
      snapshot.revealed = revealAnswer(exercise, previous.exercise.step?.id);
      snapshot.feedback = exercise.explanation;
      snapshot.completed = true;
      break;
    case 'finish-no-recall':
      evidence.noRecall = true;
      snapshot.completed = true;
      break;
    case 'self-assess':
      if (!previous.rubric) throw new AttemptError(400, 'A self-assessment is unavailable.');
      snapshot.completed = true;
      break;
    case 'submit': {
      const response = action.response;
      const control = previous.exercise.response;
      if (control.type !== response.type || (response.type === 'text' && !response.text.trim()) ||
          (response.type === 'choice' && control.type === 'choice' && !control.options.some(({ id }) => id === response.optionId))) {
        throw new AttemptError(400, 'Enter a valid response.');
      }
      recordAssessment(snapshot, exercise, evidence, assessExercise(exercise, response, { mode: evidence.mode, stepId: previous.exercise.step?.id }));
      break;
    }
  }
  evidence.completed = snapshot.completed;
  return snapshot;
}

/** Records the review event and its updated schedule in the attempt transaction. */
async function saveReview(tx: Transaction, snapshot: AttemptSnapshot, evidence: RecallEvidence, now: Date, reviewCycle: string | null): Promise<void> {
  const grade = gradeRecall(evidence);
  if (grade === null) return;
  const exerciseId = snapshot.exercise.id;
  const { rows } = await tx.execute({ sql: 'SELECT repetitions, interval_days, ease_factor, due_at FROM learning_review_state WHERE exercise_id = ?', args: [exerciseId] });
  const previous = rows[0];
  if ((previous ? String(previous.due_at) : null) !== reviewCycle) throw new AttemptError(409, 'A review has already been recorded. Start a practice attempt instead.');
  const { repetitions, intervalDays, easeFactor } = calculateSM2({
    repetitions: Number(previous?.repetitions ?? 0), intervalDays: Number(previous?.interval_days ?? 0),
    easeFactor: Number(previous?.ease_factor ?? 2.5), grade,
  });
  const dueAt = new Date(now.getTime() + intervalDays * 86400000).toISOString();
  await tx.batch([
    { sql: 'INSERT INTO learning_review_events VALUES (?, ?, ?, ?, ?)', args: [randomUUID(), snapshot.id, exerciseId, JSON.stringify({ grade, correct: evidence.correct }), now.toISOString()] },
    {
      sql: `INSERT INTO learning_review_state (exercise_id, repetitions, interval_days, ease_factor, due_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(exercise_id) DO UPDATE SET repetitions = excluded.repetitions,
        interval_days = excluded.interval_days, ease_factor = excluded.ease_factor, due_at = excluded.due_at, updated_at = excluded.updated_at`,
      args: [exerciseId, repetitions, intervalDays, easeFactor, dueAt, now.toISOString()],
    },
  ]);
}

/** Saves one action with version checking and deterministic replay before returning any feedback. */
export async function applyAttemptAction(db: Client, { attemptId, actionId, expectedVersion, action, now }: {
  attemptId: string; actionId: string; expectedVersion: number; action: AttemptAction; now: Date;
}): Promise<AttemptSnapshot> {
  const tx = await db.transaction('write');
  try {
    const { rows } = await tx.execute({ sql: 'SELECT exercise_id, mode, state, evidence, version FROM learning_attempts WHERE attempt_id = ?', args: [attemptId] });
    const row = rows[0];
    if (!row) throw new AttemptError(404, 'Attempt unavailable.');
    const stored = JSON.parse(String(row.state)) as AttemptState;
    if (Object.hasOwn(stored.receipts, actionId)) return stored.receipts[actionId];
    if (Number(row.version) !== expectedVersion || stored.snapshot.completed) throw new AttemptError(409, 'This attempt has changed. Reload to continue.');
    const exercise = await readExercise(tx, String(row.exercise_id), row.mode as StudyMode);
    const evidence = JSON.parse(String(row.evidence)) as RecallEvidence;
    const snapshot = advance(stored.snapshot, exercise, evidence, action);
    const state = { ...stored, snapshot, receipts: { ...stored.receipts, [actionId]: snapshot } };
    const update = await tx.execute({
      sql: 'UPDATE learning_attempts SET state = ?, evidence = ?, version = ?, updated_at = ?, completed_at = ? WHERE attempt_id = ? AND version = ?',
      args: [JSON.stringify(state), JSON.stringify(evidence), snapshot.version, now.toISOString(), snapshot.completed ? now.toISOString() : null, attemptId, expectedVersion],
    });
    if (update.rowsAffected !== 1) throw new AttemptError(409, 'This attempt has changed. Reload to continue.');
    if (snapshot.completed) await saveReview(tx, snapshot, evidence, now, stored.reviewCycle);
    await tx.commit();
    return snapshot;
  } finally { tx.close(); }
}
