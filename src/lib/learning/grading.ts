import type { StudyMode } from './assessment';

/** Evidence observed by the server over one recall attempt. */
export interface RecallEvidence {
  mode: StudyMode;
  completed: boolean;
  correct: boolean;
  unaidedErrors: number;
  hintsUsed: number;
  revealed: boolean;
  noRecall: boolean;
  selfAssessed?: boolean;
}

/** An SM-2 grade derived from recorded review evidence. */
export type RecallGrade = 0 | 1 | 2 | 3 | 4 | 5;

/** Grades completed scheduled reviews, keeping voluntary and manually assessed work separate. */
export function gradeRecall(evidence: RecallEvidence): RecallGrade | null {
  if (evidence.mode !== 'review' || !evidence.completed || evidence.selfAssessed) return null;
  if (evidence.noRecall) return 0;
  if (evidence.hintsUsed > 0 || evidence.revealed) return 2;
  if (!evidence.correct) return 1;
  if (evidence.unaidedErrors === 0) return 5;
  if (evidence.unaidedErrors === 1) return 4;
  return 3;
}
