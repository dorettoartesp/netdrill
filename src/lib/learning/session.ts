import type { Client } from '@libsql/client';
import { isExerciseModeAllowed } from './assessment';
import type { Exercise } from './content';
import { isUnaidedEvidence } from './progress';
import type { RecallEvidence } from './grading';

/** Percentages allocated to scheduled review, voluntary practice and new learning. */
export interface Allocation { review: number; practice: number; learn: number }
const buckets = ['review', 'practice', 'learn'] as const;
type Bucket = typeof buckets[number];
/** Default session percentages. */
export const defaultAllocation: Allocation = { review: 50, practice: 30, learn: 20 };

/** Validates the requested percentages and returns approximate minutes per bucket. */
export function allocateMinutes(minutes: number, allocation: Allocation): Allocation {
  if (!Number.isInteger(minutes) || minutes <= 0 || buckets.some(key => !Number.isInteger(allocation[key]) || allocation[key] < 0) ||
      buckets.reduce((sum, key) => sum + allocation[key], 0) !== 100) throw new RangeError('Allocation must total 100%.');
  return { review: minutes * allocation.review / 100, practice: minutes * allocation.practice / 100, learn: minutes * allocation.learn / 100 };
}

/** A public session entry without exercise answers. */
export interface SessionItem { id: string; topic: string; title: string; minutes: number; dueAt?: string }
/** Public session preview. Untimed sessions have no minute allocation. */
export interface SessionPlan { minutes: number | null; allocation: Allocation | null; review: SessionItem[]; practice: SessionItem[]; learn: SessionItem[]; initialReview: SessionItem | null }

/** Interleaves voluntary items by topic while keeping authored order within each topic. */
function interleave(items: SessionItem[]): SessionItem[] {
  const groups = new Map<string, SessionItem[]>();
  for (const item of items) {
    const group = groups.get(item.topic) ?? [];
    group.push(item);
    groups.set(item.topic, group);
  }
  const ordered: SessionItem[] = [];
  for (let i = 0; ordered.length < items.length; i++) {
    for (const group of Array.from(groups.values())) if (group[i]) ordered.push(group[i]);
  }
  return ordered;
}

/** Builds approximate budgets from due items, demonstrated weaknesses and incomplete lessons. */
export async function buildLearningSession(db: Client, options: { topics: string[]; minutes: number | null; allocation: Allocation; now: Date }): Promise<SessionPlan> {
  const { topics, minutes, allocation, now } = options;
  const requested = allocateMinutes(minutes ?? 100, allocation);
  const { rows } = await db.execute({
    sql: `SELECT e.id, e.kind, e.topic, r.due_at,
      json_extract(e.body, '$.title') AS title, json_extract(e.body, '$.type') AS type,
      json_extract(e.body, '$.estimatedMinutes') AS minutes, json_extract(e.body, '$.answer.kind') AS answer_kind,
      (SELECT a.evidence FROM learning_attempts a WHERE a.exercise_id = e.id AND a.completed_at IS NOT NULL
        AND a.mode != 'guided' ORDER BY a.completed_at DESC, a.attempt_id LIMIT 1) AS evidence
      FROM learning_entities e LEFT JOIN learning_review_state r ON r.exercise_id = e.id
      LEFT JOIN learning_lesson_progress p ON p.lesson_id = e.id
      LEFT JOIN learning_entities m ON m.id = json_extract(e.body, '$.moduleId') AND m.kind = 'module'
      WHERE (e.kind = 'exercise' OR (e.kind = 'lesson' AND COALESCE(p.status, '') != 'completed'))
        AND (? = '[]' OR e.topic IN (SELECT value FROM json_each(?)))
      ORDER BY e.topic, json_extract(m.body, '$.position'), m.id, json_extract(e.body, '$.position'), e.id`,
    args: [JSON.stringify(topics), JSON.stringify(topics)],
  });
  const available: Record<Bucket, SessionItem[]> = { review: [], practice: [], learn: [] };
  let initialReview: SessionItem | null = null;
  let initialReviewIsCommand = false;
  for (const row of rows) {
    const id = String(row.id);
    const item = { id, topic: String(row.topic), title: String(row.title ?? id.split('.').slice(1).join(' ').replaceAll('-', ' ')),
      minutes: Number(row.minutes ?? (row.kind === 'lesson' ? 10 : 3)) };
    if (row.kind === 'lesson') available.learn.push(item);
    else if (isExerciseModeAllowed(row.type as Exercise['type'], 'review')) {
      // Prefer direct command recall for an introduction to review. Exclude scenarios
      // because a later step can switch to a manual rubric.
      const isCommand = row.type === 'command-recall';
      if (row.due_at === null && row.type !== 'troubleshooting' && row.answer_kind !== 'self-assessed' &&
          (!initialReview || (isCommand && !initialReviewIsCommand))) {
        initialReview = item;
        initialReviewIsCommand = isCommand;
      }
      if (typeof row.due_at === 'string' && row.due_at <= now.toISOString()) available.review.push({ ...item, dueAt: row.due_at });
      else if (row.evidence) {
        const evidence = JSON.parse(String(row.evidence)) as RecallEvidence;
        if (isUnaidedEvidence(evidence) && (!evidence.correct || evidence.unaidedErrors > 0)) available.practice.push(item);
      }
    }
  }
  available.review.sort((a, b) => a.dueAt!.localeCompare(b.dueAt!) || a.id.localeCompare(b.id));
  available.practice = interleave(available.practice);
  if (minutes === null) return { ...available, minutes, allocation: null, initialReview };
  const plan: SessionPlan = { review: [], practice: [], learn: [], minutes, allocation: requested, initialReview };
  const used: Allocation = { review: 0, practice: 0, learn: 0 };
  /** Fills one bucket while accounting for approximate item durations. */
  function fill(key: Bucket, budget: number) {
    while (available[key].length && used[key] < budget) {
      const index = available[key].findIndex(item => used[key] + item.minutes <= budget);
      if (index < 0) break;
      const [next] = available[key].splice(index, 1);
      plan[key].push(next);
      used[key] += next.minutes;
    }
  }
  const order = Object.fromEntries(buckets.map(key => [key, new Map(available[key].map((item, index) => [item.id, index]))]));
  for (const key of buckets) fill(key, requested[key]);
  for (const key of buckets) fill(key, used[key] + Math.max(0, minutes - buckets.reduce((sum, k) => sum + used[k], 0)));
  for (const key of buckets) plan[key].sort((a, b) => order[key].get(a.id)! - order[key].get(b.id)!);
  return plan;
}
