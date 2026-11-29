import { describe, expect, it } from 'vitest';
import { assessExercise, isExerciseModeAllowed, toPublicExercise } from '../src/lib/learning/assessment';
import type { Exercise } from '../src/lib/learning/content';

const common = {
  id: 'linux.test', prompt: 'Inspect TCP listeners.', competencyIds: ['linux.sockets'],
  difficulty: 'foundation', hints: ['private hint'], explanation: 'private explanation',
  learningIds: ['linux.private-body'], executionMode: 'simulated',
} as const;
const exercise = {
  ...common, competencyIds: [...common.competencyIds], hints: [...common.hints], learningIds: [...common.learningIds],
  type: 'command-recall', answer: { canonical: "ss -l -t 'sport = :80'", alternatives: ["ss -lt 'sport = :80'"], normalization: 'exact' },
} satisfies Exercise;

describe('assessExercise', () => {
  it.each(["ss -l -t 'sport = :80'", "ss -lt 'sport = :80'"])('accepts the authored form %s', (text) => {
    expect(assessExercise(exercise, { type: 'text', text }).status).toBe('correct');
  });

  it.each(["ss -t -l 'sport = :80'", "SS -l -t 'sport = :80'", 'ss -l -t "sport = :80"', "ss -l -t 'sport = :80' "])(
    'rejects the unauthored form %s without revealing the answer', (text) => {
      const result = assessExercise(exercise, { type: 'text', text });
      expect(result.status).toBe('incorrect');
      expect(JSON.stringify(result)).not.toContain('private explanation');
      expect(JSON.stringify(result)).not.toContain(exercise.answer.canonical);
    },
  );

  it('only folds case and whitespace when authored', () => {
    expect(assessExercise({ ...exercise, type: 'concept-recall', answer: {
      canonical: 'Local host', alternatives: [], normalization: 'case-insensitive-trim',
    } }, { type: 'text', text: '  LOCAL HOST  ' }).status).toBe('correct');
    expect(assessExercise({ ...exercise, answer: { ...exercise.answer, normalization: 'trim' } },
      { type: 'text', text: `  ${exercise.answer.canonical}  ` }).status).toBe('correct');
  });

  it('returns an explicit manual rubric without auto-passing', () => {
    expect(assessExercise({ ...exercise, type: 'concept-recall', answer: {
      kind: 'self-assessed', rubric: ['Identify loopback.'],
    } }, { type: 'text', text: 'Identify loopback.' })).toMatchObject({
      status: 'self-assess', rubric: ['Identify loopback.'],
    });
  });

  it('uses authored branch observations and does not project future steps', () => {
    const scenario: Exercise = { ...exercise, type: 'troubleshooting', steps: [
      { id: 'start', prompt: 'Select the address.', observation: 'Loopback is listening.',
        answer: { kind: 'choice', options: [{ id: 'a', text: 'Loopback' }, { id: 'b', text: 'Wildcard' }], correctOptionId: 'a' },
        onCorrect: { type: 'continue', nextStepId: 'next', feedback: 'Continue inspecting.' },
        onIncorrect: { type: 'complete', success: false, feedback: 'Inspect bind scope.' } },
      { id: 'next', prompt: 'Identify the listener.', observation: 'Authored second observation.',
        answer: exercise.answer, onCorrect: { type: 'complete', success: true, feedback: 'Verified.' },
        onIncorrect: { type: 'complete', success: false, feedback: 'Review the listener.' } },
    ] };
    const initial = JSON.stringify(toPublicExercise(scenario, 'review'));
    expect(initial).toContain('Loopback is listening.');
    expect(initial).not.toContain('Authored second observation.');
    expect(initial).not.toContain('correctOptionId');
    expect(assessExercise(scenario, { type: 'choice', optionId: 'a' })).toMatchObject({
      status: 'scenario-continuation', correct: true,
      step: { id: 'next', observation: 'Authored second observation.', response: { type: 'text' } },
    });
    expect(assessExercise(scenario, { type: 'choice', optionId: 'b' }).status).toBe('incorrect');
    expect(assessExercise(scenario, { type: 'text', text: exercise.answer.canonical }, { stepId: 'next' }).status).toBe('correct');
  });
  it('keeps manual scenario rubrics behind a nonblank response', () => {
    const scenario: Exercise = { ...exercise, type: 'troubleshooting', steps: [{
      id: 'start', prompt: 'Explain the observed bind.', observation: 'An address is displayed.',
      answer: { kind: 'self-assessed', rubric: ['Discuss the address scope.'] },
      onCorrect: { type: 'complete', success: true, feedback: 'Complete.' },
      onIncorrect: { type: 'complete', success: false, feedback: 'Review the address scope.' },
    }] };
    expect(JSON.stringify(toPublicExercise(scenario, 'review'))).not.toContain('Discuss the address scope.');
    expect(assessExercise(scenario, { type: 'text', text: ' ' })).toEqual({
      status: 'incorrect', feedback: 'Enter a response before continuing.',
    });
    expect(assessExercise(scenario, { type: 'text', text: 'A bind explanation.' })).toEqual({
      status: 'self-assess', rubric: ['Discuss the address scope.'],
    });
    expect(() => assessExercise(scenario, { type: 'text', text: 'Example' }, { stepId: 'absent' })).toThrow();
  });

  it('provides authored guidance after a guided mismatch', () => {
    expect(assessExercise(exercise, { type: 'text', text: 'ss' }, { mode: 'guided' })).toEqual({
      status: 'incorrect', feedback: exercise.explanation,
    });
  });
});

describe('toPublicExercise', () => {
  it.each(['review', 'practice'] as const)('omits private material from %s', (mode) => {
    const payload = JSON.stringify(toPublicExercise(exercise, mode));
    expect(payload).toContain(exercise.prompt);
    for (const secret of [exercise.answer.canonical, ...exercise.answer.alternatives, ...exercise.hints, exercise.explanation, ...exercise.learningIds]) {
      expect(payload).not.toContain(secret);
    }
  });

  it('does not allow a guided typing prompt to enter an unaided mode', () => {
    const guided: Exercise = { ...exercise, type: 'guided-typing', prompt: exercise.answer.canonical };
    for (const mode of ['practice', 'review'] as const) {
      expect(() => toPublicExercise(guided, mode)).toThrow();
      expect(isExerciseModeAllowed(guided.type, mode)).toBe(false);
      expect(() => assessExercise(guided, { type: 'text', text: exercise.answer.canonical }, { mode })).toThrow();
    }
    expect(isExerciseModeAllowed(guided.type, 'guided')).toBe(true);
    expect(toPublicExercise(guided, 'guided')).toMatchObject({ target: exercise.answer.canonical });
  });

  it('provides a typing target only in guided mode', () => {
    expect(toPublicExercise(exercise, 'guided')).toMatchObject({ target: exercise.answer.canonical });
    expect(toPublicExercise(exercise, 'review')).not.toHaveProperty('target');
  });
});
