import { isDeepStrictEqual } from 'node:util';
import type { Client, InStatement, Transaction } from '@libsql/client';
import { listLearningEntities } from './catalog';
import { LEARNING_PACK_FORMAT, parseLearningPack, type ContentIssue, type Exercise, type LearningPack } from './content';
import { auditLearningPack } from './editorial';
import { collectEntities, learningCollections, validateReferences } from './references';
import { createLearningStorage, LEARNING_SCHEMA_VERSION, readLearningSchemaVersion } from './storage';

interface LearningImportSummary {
  /** New entities, including the topic for its first import. */
  created: number;
  /** Existing entities with changed bodies. */
  updated: number;
  /** Submitted entities with bodies identical to the stored versions. */
  unchanged: number;
}

/** The preview or commit summary, or the issues that prevented either. */
export type LearningImportResult =
  | { ok: true; dryRun: boolean; summary: LearningImportSummary; warnings: ContentIssue[] }
  | { ok: false; issues: ContentIssue[] };

/** Indicates that the requested topic has no authored content. */
export class LearningTopicNotFound extends Error {}

type LearningReader = Pick<Transaction, 'execute'>;

/** Detects volatile local storage that libSQL 0.14 detaches for interactive transactions. */
async function isInMemoryCatalog(db: Client): Promise<boolean> {
  if (db.protocol !== 'file') return false;
  const { rows } = await db.execute('PRAGMA database_list');
  return rows.find(({ name }) => name === 'main')?.file === '';
}

/** Reads the owned catalog version without creating any tables. */
async function hasLearningStorage(reader: LearningReader): Promise<boolean> {
  const version = await readLearningSchemaVersion(reader);
  if (version !== null && version !== LEARNING_SCHEMA_VERSION) {
    throw new Error('The existing learning schema version is unsupported.');
  }
  return version !== null;
}

type ScenarioStep = Extract<Exercise, { type: 'troubleshooting' }>['steps'][number];
type Answer = ScenarioStep['answer'] | Exclude<Exercise, { type: 'troubleshooting' }>['answer'];

/** Compares typed alternatives as an accepted set and preserves authored choice and rubric order. */
function answerSemantics(answer: Answer): Answer {
  if (!('alternatives' in answer)) return answer;
  const normalized = answer.alternatives.map((alternative) => {
    if (answer.normalization === 'exact') return alternative;
    if (answer.normalization === 'trim') return alternative.trim();
    return alternative.trim().toLowerCase();
  });
  return { ...answer, alternatives: Array.from(new Set(normalized)).sort() };
}

/** Selects the authored fields that determine what an attempt asks and how it records evidence. */
function assessmentSemantics(exercise: Exercise): unknown {
  const { type, competencyIds, prompt, hints, executionMode, labSpecRef } = exercise;
  const common = { type, competencyIds: Array.from(new Set(competencyIds)).sort(), prompt, hints, executionMode, labSpecRef };
  if (exercise.type === 'troubleshooting') {
    return {
      ...common,
      firstStepId: exercise.steps[0].id,
      steps: Object.fromEntries(exercise.steps.map(({ id, prompt, observation, answer, onCorrect, onIncorrect }) => [
        id,
        { prompt, observation, answer: answerSemantics(answer), onCorrect: outcomeSemantics(onCorrect), onIncorrect: outcomeSemantics(onIncorrect) },
      ])),
    };
  }
  return { ...common, observation: 'observation' in exercise ? exercise.observation : undefined, answer: answerSemantics(exercise.answer) };
}

/** Excludes editorial feedback while retaining a scenario's assessment transition. */
function outcomeSemantics({ feedback: _feedback, ...outcome }: ScenarioStep['onCorrect']) {
  return outcome;
}

/**
 * Previews or transactionally merges a learning pack into the catalog.
 *
 * @param db - The libSQL catalog, which may have no learning schema yet. Writes require a local file or remote database.
 * @param raw - An unknown JSON value to validate.
 * @param opts - Whether to use a read-only preview.
 * @returns Change counts and warnings or the issues that prevent the merge.
 */
export async function importLearningPack(
  db: Client,
  raw: unknown,
  opts: { dryRun: boolean },
): Promise<LearningImportResult> {
  const parsed = parseLearningPack(raw);
  if (!parsed.ok) return parsed;
  const { pack } = parsed;
  const warnings = auditLearningPack(pack);

  try {
    const inMemory = await isInMemoryCatalog(db);
    if (inMemory && !opts.dryRun) throw new Error('Import requires durable learning storage.');

    const transaction = inMemory ? null : await db.transaction(opts.dryRun ? 'read' : 'write');
    const reader = transaction ?? db;
    try {
      const initialized = await hasLearningStorage(reader);
      const catalog = initialized ? await listLearningEntities(reader, {}) : [];
      const existing = new Map(catalog.map((entity) => [entity.id, entity]));
      const records = collectEntities(pack);
      const submitted = new Set(records.map(({ id }) => id));
      const links = new Map<string, InStatement[]>();
      const issues = validateReferences(pack, existing, (from, to, relation) => {
        if (opts.dryRun || !submitted.has(from)) return;
        const outgoing = links.get(from) ?? [];
        outgoing.push({
          sql: 'INSERT OR IGNORE INTO main.learning_links (from_id, to_id, relation) VALUES (?, ?, ?)',
          args: [from, to, relation],
        });
        links.set(from, outgoing);
      });
      if (issues.length) return { ok: false, issues };

      const changedAssessments = pack.exercises.flatMap((exercise, index) => {
        const previous = existing.get(exercise.id);
        return previous && !isDeepStrictEqual(assessmentSemantics(previous.body as Exercise), assessmentSemantics(exercise))
          ? [{ id: exercise.id, index }]
          : [];
      });
      if (changedAssessments.length) {
        const { rows } = await reader.execute({
          sql: `SELECT id.value AS id FROM json_each(?) AS id
                WHERE EXISTS (SELECT 1 FROM main.learning_attempts WHERE exercise_id = id.value)`,
          args: [JSON.stringify(changedAssessments.map(({ id }) => id))],
        });
        const attempted = new Set(rows.map(({ id }) => id));
        for (const { id, index } of changedAssessments) {
          if (attempted.has(id)) issues.push({
            path: `exercises[${index}].id`, code: 'assessment-conflict',
            message: 'An exercise with attempts requires a new ID when its assessment changes.',
          });
        }
      }
      if (issues.length) return { ok: false, issues };

      const summary: LearningImportSummary = { created: 0, updated: 0, unchanged: 0 };
      const entities: InStatement[] = [];
      const relationships: InStatement[] = [];
      const now = new Date().toISOString();
      for (const entity of records) {
        const previous = existing.get(entity.id);
        if (previous && isDeepStrictEqual(previous.body, entity.body)) {
          summary.unchanged++;
          continue;
        }
        if (previous) summary.updated++;
        else summary.created++;

        entities.push({
          sql: `INSERT INTO main.learning_entities (id, kind, topic, body, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
          args: [entity.id, entity.kind, entity.topic, JSON.stringify(entity.body), now, now],
        });
        if (previous) relationships.push({
          sql: 'DELETE FROM main.learning_links WHERE from_id = ?', args: [entity.id],
        });
        relationships.push(...(links.get(entity.id) ?? []));
      }
      if (!opts.dryRun && transaction) {
        if (!initialized) await createLearningStorage(transaction);
        if (entities.length) await transaction.batch([...entities, ...relationships]);
        await transaction.commit();
      }
      return { ok: true, dryRun: opts.dryRun, summary, warnings };
    } finally {
      transaction?.close();
    }
  } catch {
    return {
      ok: false,
      issues: [{ path: '', code: 'storage-failure', message: 'The import could not be completed. Try again.' }],
    };
  }
}

/**
 * Exports the current authored catalog for one topic in deterministic order.
 *
 * @param db - The libSQL catalog.
 * @param topic - The exact slug of the topic to export.
 * @returns A validated v2 pack containing only the topic's authored records.
 * @throws {LearningTopicNotFound} If the topic does not exist.
 */
export async function exportLearningPack(db: Client, topic: string): Promise<LearningPack> {
  const transaction = await isInMemoryCatalog(db) ? null : await db.transaction('read');
  const reader = transaction ?? db;
  try {
    const records = await hasLearningStorage(reader) ? await listLearningEntities(reader, { topic }) : [];
    const topicRecord = records.find(({ kind }) => kind === 'topic');
    if (!topicRecord) throw new LearningTopicNotFound('The requested topic does not exist.');

    const pack = parseLearningPack({
      format: LEARNING_PACK_FORMAT,
      topic: topicRecord.body,
      ...Object.fromEntries(Object.entries(learningCollections).map(([kind, name]) => [
        name, records.filter((record) => record.kind === kind).map(({ body }) => body),
      ])),
    });
    if (!pack.ok) throw new Error('The stored topic could not be exported.');
    return pack.pack;
  } finally {
    transaction?.close();
  }
}
