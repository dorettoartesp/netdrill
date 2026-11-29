import { z } from 'zod';
import { formatPath } from '../content/schema';

/** The version identifier for instructional packs. */
export const LEARNING_PACK_FORMAT = 'netdrill.pack/v2';

const topicSlug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
const entityId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}\.[a-z0-9][a-z0-9.-]{0,79}$/);
const localId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/);
const prose = z.string().trim().min(1);
/** Commands, responses and observations retain their original whitespace and case. */
const verbatim = z.string().regex(/\S/);
const difficulty = z.enum(['foundation', 'intermediate', 'advanced']);
const position = z.number().int().nonnegative();
const estimatedMinutes = z.number().int().positive().optional();
const entityRefs = z.array(entityId).default([]);
const notes = z.array(prose).default([]);

const topicSchema = z.strictObject({
  slug: topicSlug,
  title: prose,
  description: prose.optional(),
});

const moduleSchema = z.strictObject({
  id: entityId,
  title: prose,
  description: prose,
  position,
  lessonIds: entityRefs,
});

const sectionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), text: prose }),
  z.strictObject({ type: z.literal('concept'), conceptId: entityId }),
  z.strictObject({ type: z.literal('worked-example'), commandId: entityId, exampleId: localId }),
  z.strictObject({ type: z.literal('procedure'), procedureId: entityId }),
  z.strictObject({ type: z.literal('practice'), exerciseId: entityId }),
]);

const lessonSchema = z.strictObject({
  id: entityId,
  title: prose,
  moduleId: entityId,
  position,
  objectives: z.array(prose).min(1),
  difficulty,
  estimatedMinutes,
  prerequisiteIds: entityRefs,
  competencyIds: entityRefs,
  conceptIds: entityRefs,
  commandIds: entityRefs,
  exerciseIds: entityRefs,
  sections: z.array(sectionSchema).min(1),
});

const competencySchema = z.strictObject({
  id: entityId,
  title: prose,
  outcome: prose,
  prerequisiteIds: entityRefs,
});

const conceptSchema = z.strictObject({
  id: entityId,
  title: prose,
  explanation: prose,
  example: prose,
  misconceptions: notes,
  sourceIds: entityRefs,
});

const flagSchema = z.strictObject({
  id: localId,
  forms: z.array(verbatim).min(1),
  argumentId: localId.optional(),
  defaultBehavior: prose,
  purpose: prose,
  whenToUse: prose,
  examples: z.array(verbatim).min(1),
  interactions: notes,
  constraints: notes,
});

const argumentSchema = z.strictObject({
  id: localId,
  syntax: verbatim,
  format: prose,
  acceptedValues: notes,
  units: prose.optional(),
  required: z.boolean(),
  examples: z.array(verbatim).min(1),
});

const outputSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('simulated'), text: verbatim }),
  z.strictObject({ type: z.literal('no-output') }),
]);

const tokenFields = { token: verbatim, explanation: prose };
const bindingFields = { id: localId, commandId: entityId.optional(), ...tokenFields };
const tokenSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('flag'), ...bindingFields }),
  z.strictObject({ type: z.literal('argument'), ...bindingFields }),
  z.strictObject({ type: z.literal('literal'), ...tokenFields }),
]);

const exampleSchema = z.strictObject({
  id: localId,
  title: prose,
  scenario: prose,
  command: verbatim,
  tokens: z.array(tokenSchema),
  output: outputSchema,
  interpretation: prose,
  difficulty,
  risks: notes,
});

const commandSchema = z.strictObject({
  id: entityId,
  name: prose,
  summary: prose,
  synopsis: verbatim,
  defaultBehavior: prose,
  description: prose,
  platform: prose,
  version: prose,
  flags: z.array(flagSchema),
  arguments: z.array(argumentSchema),
  examples: z.array(exampleSchema),
  pitfalls: notes,
  conceptIds: entityRefs,
  sourceIds: entityRefs,
  useCases: z.array(z.strictObject({ situation: prose, decision: prose })).default([]),
  exampleCountRationale: prose.optional(),
});

const procedureSchema = z.strictObject({
  id: entityId,
  title: prose,
  scenario: prose,
  goal: prose,
  steps: z.array(z.strictObject({
    command: verbatim,
    purpose: prose,
    interpretation: prose,
    output: outputSchema.optional(),
  })).min(1),
  preconditions: notes,
  expectedOutcomes: z.array(prose).min(1),
  safetyNotes: notes,
  recoveryNotes: notes,
  sourceIds: entityRefs,
});

const answerFields = {
  canonical: verbatim,
  alternatives: z.array(verbatim).default([]),
};
const commandAnswerSchema = z.strictObject({
  ...answerFields,
  normalization: z.enum(['exact', 'trim']),
});
const interpretationAnswerSchema = z.union([
  z.strictObject({
    ...answerFields,
    normalization: z.enum(['exact', 'trim', 'case-insensitive-trim']),
  }),
  z.strictObject({
    kind: z.literal('choice'),
    options: z.array(z.strictObject({ id: localId, text: prose })).min(2),
    correctOptionId: localId,
  }).superRefine(({ options, correctOptionId }, ctx) => {
    const seen = new Set<string>();
    options.forEach(({ id }, index) => {
      if (seen.has(id)) {
        ctx.addIssue({ code: 'custom', path: ['options', index, 'id'], message: `Duplicate choice option ID "${id}".` });
      }
      seen.add(id);
    });
    if (!seen.has(correctOptionId)) {
      ctx.addIssue({ code: 'custom', path: ['correctOptionId'], message: 'Select an ID from the authored options.' });
    }
  }),
  z.strictObject({ kind: z.literal('self-assessed'), rubric: z.array(prose).min(1) }),
]);

const outcomeSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('continue'), nextStepId: localId, feedback: prose }),
  z.strictObject({ type: z.literal('complete'), success: z.boolean(), feedback: prose }),
]);

const exerciseFields = {
  id: entityId,
  prompt: prose,
  competencyIds: z.array(entityId).min(1),
  difficulty,
  estimatedMinutes,
  hints: notes,
  explanation: prose,
  learningIds: entityRefs,
  executionMode: z.literal('simulated').default('simulated'),
  labSpecRef: entityId.optional(),
};
const exerciseSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...exerciseFields,
    type: z.enum(['guided-typing', 'command-recall', 'flag-recall', 'fill-argument', 'command-correction']),
    answer: commandAnswerSchema,
  }),
  z.strictObject({
    ...exerciseFields,
    type: z.literal('concept-recall'),
    observation: verbatim.optional(),
    answer: interpretationAnswerSchema,
  }),
  z.strictObject({
    ...exerciseFields,
    type: z.literal('output-interpretation'),
    observation: verbatim,
    answer: interpretationAnswerSchema,
  }),
  z.strictObject({
    ...exerciseFields,
    type: z.literal('troubleshooting'),
    steps: z.array(z.strictObject({
      id: localId,
      prompt: prose,
      observation: verbatim,
      answer: interpretationAnswerSchema,
      onCorrect: outcomeSchema,
      onIncorrect: outcomeSchema,
    })).min(1),
  }),
]);

const sourceSchema = z.strictObject({
  id: entityId,
  title: prose,
  url: z.url({ protocol: /^https?$/ }).regex(/^https?:\/\//i),
  version: prose,
  platform: prose,
  verifiedOn: z.iso.date().optional(),
});

const entityCollections = ['modules', 'lessons', 'competencies', 'concepts', 'commands', 'procedures', 'exercises', 'sources'] as const;

/** Validates the structure and pack-wide identities of v2 instructional content. */
export const learningPackSchema = z.strictObject({
  format: z.literal(LEARNING_PACK_FORMAT),
  topic: topicSchema,
  modules: z.array(moduleSchema).default([]),
  lessons: z.array(lessonSchema).default([]),
  competencies: z.array(competencySchema).default([]),
  concepts: z.array(conceptSchema).default([]),
  commands: z.array(commandSchema).default([]),
  procedures: z.array(procedureSchema).default([]),
  exercises: z.array(exerciseSchema).default([]),
  sources: z.array(sourceSchema).default([]),
}).superRefine((pack, ctx) => {
  if (entityCollections.every((collection) => !pack[collection].length)) {
    ctx.addIssue({ code: 'custom', message: 'The pack must include at least one learning entity.' });
  }

  const prefix = `${pack.topic.slug}.`;
  const seen = new Set<string>();
  for (const collection of entityCollections) {
    pack[collection].forEach(({ id }, index) => {
      const path = [collection, index, 'id'];
      if (!id.startsWith(prefix)) {
        ctx.addIssue({ code: 'custom', path, message: `Entity IDs must start with "${prefix}".` });
      }
      if (seen.has(id)) {
        ctx.addIssue({ code: 'custom', path, message: `Duplicate entity ID "${id}".` });
      }
      seen.add(id);
    });
  }
});

/** Validated pack with defaults applied to omitted authoring fields. */
export type LearningPack = z.infer<typeof learningPackSchema>;
/** The kinds of top-level records that may be stored in the learning catalog. */
export type EntityKind = 'topic' | 'module' | 'lesson' | 'competency' | 'concept' | 'command' | 'procedure' | 'exercise' | 'source';
/** An authored exercise with a type-specific answer or troubleshooting steps. */
export type Exercise = z.infer<typeof exerciseSchema>;
/** An ordered curriculum lesson with objectives and references. */
export type Lesson = z.infer<typeof lessonSchema>;
/** An authored command reference with options, arguments and worked examples. */
export type Command = z.infer<typeof commandSchema>;
/** One ordered content block or reference in a lesson. */
export type LearningSection = z.infer<typeof sectionSchema>;

/** A content problem with a stable code and a dotted path into the authored pack. */
export interface ContentIssue {
  /** Location in the pack, or the empty string for the root. */
  path: string;
  /** A human-readable explanation of the problem. */
  message: string;
  /** Machine-readable issue identifier. */
  code: string;
}

/**
 * Parses an unknown JSON value as a v2 instructional pack.
 *
 * @param raw - The authored JSON value.
 * @returns The validated pack or an array of errors located by field path.
 */
export function parseLearningPack(raw: unknown): { ok: true; pack: LearningPack } | { ok: false; issues: ContentIssue[] } {
  const result = learningPackSchema.safeParse(raw);
  if (result.success) return { ok: true, pack: result.data };
  return {
    ok: false,
    issues: result.error.issues.map(({ path, message, code }) => ({ path: formatPath(path), message, code })),
  };
}

/**
 * Generates the JSON Schema for authors, preserving optional inputs with defaults.
 *
 * @returns The draft 2020-12 schema representing the v2 pack structure.
 */
export function learningPackJsonSchema(): Record<string, unknown> {
  return {
    ...z.toJSONSchema(learningPackSchema, { io: 'input' }),
    anyOf: entityCollections.map((collection) => ({
      required: [collection],
      properties: { [collection]: { minItems: 1 } },
    })),
  };
}
