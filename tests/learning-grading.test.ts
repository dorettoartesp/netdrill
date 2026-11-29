import { describe, expect, it } from 'vitest';
import { gradeRecall, type RecallEvidence } from '../src/lib/learning/grading';

const first: RecallEvidence = {
  mode: 'review', completed: true, correct: true, unaidedErrors: 0,
  hintsUsed: 0, revealed: false, noRecall: false,
};

describe('gradeRecall', () => {
  it.each([[0, 5], [1, 4], [2, 3], [8, 3]])('grades a successful review with %s prior errors as %s', (errors, grade) => {
    expect(gradeRecall({ ...first, unaidedErrors: errors })).toBe(grade);
  });

  it.each([
    [{ hintsUsed: 1 }, 2], [{ revealed: true }, 2],
    [{ correct: false, unaidedErrors: 3 }, 1],
    [{ correct: false, hintsUsed: 1, noRecall: true }, 0],
    [{ completed: false }, null], [{ mode: 'guided' }, null], [{ mode: 'practice' }, null],
    [{ selfAssessed: true }, null],
  ] satisfies [Partial<RecallEvidence>, number | null][])('applies review policy to %j', (changes, grade) => {
    expect(gradeRecall({ ...first, ...changes })).toBe(grade);
  });
});
