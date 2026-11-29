import type { Exercise } from './content';

/** Controls which authored material a learner may see before answering. */
export type StudyMode = 'guided' | 'practice' | 'review';

/** Indicates whether an exercise can be offered in a study mode. */
export function isExerciseModeAllowed(type: Exercise['type'], mode: StudyMode): boolean {
  return type !== 'guided-typing' || mode === 'guided';
}

/** Rejects guided prompts that can disclose the answer during unaided modes. */
function requireExerciseMode(type: Exercise['type'], mode: StudyMode): void {
  if (!isExerciseModeAllowed(type, mode)) throw new Error('This exercise requires guided mode.');
}

/** A submission of either original learner text or an authored choice identifier. */
export type ExerciseResponse = { type: 'text'; text: string } | { type: 'choice'; optionId: string };

type ScenarioStep = Extract<Exercise, { type: 'troubleshooting' }>['steps'][number];
type Answer = ScenarioStep['answer'];

/** Response controls without the key or rubric. */
export type PublicResponse =
  | { type: 'text' }
  | { type: 'choice'; options: { id: string; text: string }[] };

/** The current simulated scenario question, without private outcomes. */
export interface PublicScenarioStep {
  id: string;
  prompt: string;
  observation: string;
  response: PublicResponse;
}

/** Fields permitted in an initial exercise payload. Observations are question inputs. */
export interface PublicExercise {
  id: string;
  type: Exercise['type'];
  prompt: string;
  mode: StudyMode;
  executionMode: Exercise['executionMode'];
  response: PublicResponse;
  observation?: string;
  step?: PublicScenarioStep;
  target?: string;
}

/** The consequence of evaluating a submission. Manual rubrics never report correctness. */
export type AssessmentResult =
  | { status: 'correct' | 'incorrect'; feedback: string }
  | { status: 'self-assess'; rubric: string[] }
  | { status: 'scenario-continuation'; correct: boolean; feedback: string; step: PublicScenarioStep };

/** Selects public response controls without copying extra authored fields. */
function publicResponse(answer: Answer): PublicResponse {
  if ('kind' in answer && answer.kind === 'choice') {
    return { type: 'choice', options: answer.options.map(({ id, text }) => ({ id, text })) };
  }
  return { type: 'text' };
}

/** Projects an authored scenario step without disclosing other steps or its expected answer. */
function publicStep({ id, prompt, observation, answer }: ScenarioStep): PublicScenarioStep {
  return { id, prompt, observation, response: publicResponse(answer) };
}

/** Returns only the fields allowed before a submission for the selected mode. */
export function toPublicExercise(exercise: Exercise, mode: StudyMode): PublicExercise {
  const { id, type, prompt, executionMode } = exercise;
  requireExerciseMode(type, mode);
  const base = { id, type, prompt, executionMode, mode };
  if (exercise.type === 'troubleshooting') {
    const step = publicStep(exercise.steps[0]);
    return { ...base, response: step.response, step };
  }
  return {
    ...base, response: publicResponse(exercise.answer),
    ...('observation' in exercise && exercise.observation !== undefined ? { observation: exercise.observation } : {}),
    ...(mode === 'guided' && 'canonical' in exercise.answer ? { target: exercise.answer.canonical } : {}),
  };
}

/** Applies only the normalization explicitly authorized by the answer contract. */
function normalize(text: string, rule: Extract<Answer, { canonical: string }>['normalization']): string {
  if (rule === 'exact') return text;
  if (rule === 'trim') return text.trim();
  return text.trim().toLowerCase();
}

/** Evaluates an authored answer without interpreting shell syntax. */
function matches(answer: Answer, response: ExerciseResponse): boolean {
  if ('canonical' in answer) {
    if (response.type !== 'text') return false;
    const input = normalize(response.text, answer.normalization);
    return [answer.canonical, ...answer.alternatives].some((entry) => normalize(entry, answer.normalization) === input);
  }
  return answer.kind === 'choice' && response.type === 'choice' && response.optionId === answer.correctOptionId;
}

/**
 * Evaluates a submission against the selected exercise or trusted current step.
 * Failed recall omits authored feedback so a retry can still count as unaided.
 */
export function assessExercise(
  exercise: Exercise, response: ExerciseResponse, context: { mode?: StudyMode; stepId?: string } = {},
): AssessmentResult {
  const { mode = 'review', stepId } = context;
  requireExerciseMode(exercise.type, mode);
  if (response.type === 'text' && !response.text.trim()) {
    return { status: 'incorrect', feedback: 'Enter a response before continuing.' };
  }
  if (exercise.type === 'troubleshooting') {
    const step = stepId === undefined ? exercise.steps[0] : exercise.steps.find(({ id }) => id === stepId);
    if (!step) throw new Error('Unknown scenario step.');
    if ('kind' in step.answer && step.answer.kind === 'self-assessed' && response.type === 'text') {
      return { status: 'self-assess', rubric: [...step.answer.rubric] };
    }
    const correct = matches(step.answer, response);
    const outcome = correct ? step.onCorrect : step.onIncorrect;
    if (outcome.type === 'continue') {
      const next = exercise.steps.find(({ id }) => id === outcome.nextStepId);
      if (!next) throw new Error('Unknown scenario transition.');
      return { status: 'scenario-continuation', correct, step: publicStep(next), feedback: 'Continue to the next observation.' };
    }
    return { status: outcome.success ? 'correct' : 'incorrect', feedback: outcome.feedback };
  }

  const { answer } = exercise;
  if ('kind' in answer && answer.kind === 'self-assessed' && response.type === 'text') {
    return { status: 'self-assess', rubric: [...answer.rubric] };
  }
  const correct = matches(answer, response);
  return correct || mode === 'guided'
    ? { status: correct ? 'correct' : 'incorrect', feedback: exercise.explanation }
    : { status: 'incorrect', feedback: 'The response did not match an accepted answer.' };
}
