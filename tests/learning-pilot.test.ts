import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { getDbClient } from '@/lib/db';
import { learningPackJsonSchema, parseLearningPack } from '@/lib/learning/content';
import { buildLearningAuthoringPrompt } from '@/lib/learning/authoring';
import { seedLearningContent } from '../scripts/seed-learning';
import { auditLearningPack } from '@/lib/learning/editorial';
import { collectEntities, validateReferences } from '@/lib/learning/references';

const pilotDirectory = 'content/v2';

/** Reads and parses the shipped pilot. */
function readPilot() {
  const result = parseLearningPack(JSON.parse(readFileSync(join(pilotDirectory, 'linux-networking.json'), 'utf8')));
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.pack;
}

it('validates the pilot structurally, semantically and editorially', () => {
  const pilot = readPilot();
  expect(pilot.modules).toHaveLength(2);
  expect(pilot.lessons).toHaveLength(3);
  expect(validateReferences(pilot, new Map())).toEqual([]);
  expect(auditLearningPack(pilot)).toEqual([]);
});

it('assesses every competency without guided typing', () => {
  const { competencies, exercises } = readPilot();
  const unaided = exercises.filter(({ type }) => type !== 'guided-typing');
  expect(new Set(unaided.flatMap(({ competencyIds }) => competencyIds)))
    .toEqual(new Set(competencies.map(({ id }) => id)));
});

it('requires composing a local port and state filter from recall', () => {
  const { exercises } = readPilot();
  const filtering = exercises.find(({ id }) => id === 'linux.recall-established-port');
  expect(filtering).toMatchObject({
    type: 'command-recall', competencyIds: ['linux.filter-sockets'],
    answer: { canonical: "ss -tn state established 'sport = :18080'" },
  });
});

it('assesses wildcard, concrete interface and loopback binds from observation', () => {
  const bind = readPilot().exercises.find(({ id }) => id === 'linux.interpret-bind-scope');
  expect(bind).toMatchObject({
    type: 'output-interpretation', competencyIds: ['linux.distinguish-binds'],
    answer: { correctOptionId: 'wildcard' },
  });
  if (bind?.type !== 'output-interpretation') throw new Error('Missing bind interpretation.');
  for (const address of ['127.0.0.1', '0.0.0.0', '192.0.2.10']) {
    expect(bind.observation).toContain(address);
  }
});

it('represents all eight exercise types and a multiline typed response', () => {
  const { exercises } = readPilot();
  expect(new Set(exercises.map(({ type }) => type))).toEqual(new Set([
    'concept-recall', 'flag-recall', 'guided-typing', 'command-recall',
    'fill-argument', 'command-correction', 'output-interpretation', 'troubleshooting',
  ]));
  expect(exercises.some((item) =>
    'answer' in item && 'canonical' in item.answer && item.answer.canonical.includes('\n'),
  )).toBe(true);

  const scenario = exercises.find(({ type }) => type === 'troubleshooting');
  if (scenario?.type !== 'troubleshooting') throw new Error('Missing troubleshooting scenario.');
  expect(scenario.steps.length).toBeGreaterThanOrEqual(2);
  expect(scenario.steps.at(-1)?.onCorrect).toMatchObject({ type: 'complete', success: true });
  expect(exercises.every(({ executionMode }) => executionMode === 'simulated')).toBe(true);
});

it('resolves every authored example token binding and progresses through distinct examples', () => {
  const { commands } = readPilot();
  expect(commands.slice(0, 2).map(({ name }) => name)).toEqual(['ss', 'lsof']);
  const byId = new Map(commands.map((command) => [command.id, command]));
  for (const command of commands) {
    const distinct = new Set(command.examples.map((example) => example.command)).size;
    if (!command.exampleCountRationale) expect(distinct).toBeGreaterThanOrEqual(8);
    expect(distinct).toBeGreaterThanOrEqual(3);
    expect(command.examples[0].difficulty).toBe('foundation');
    expect(command.examples.at(-1)?.difficulty).toBe('advanced');
    expect(command.useCases.length).toBeGreaterThanOrEqual(3);
    expect(command.pitfalls.length).toBeGreaterThanOrEqual(3);
    for (const { tokens, output } of command.examples) {
      expect(['simulated', 'no-output']).toContain(output.type);
      for (const token of tokens) {
        if (token.type === 'literal') continue;
        const owner = byId.get(token.commandId ?? command.id);
        const records = token.type === 'flag' ? owner?.flags : owner?.arguments;
        expect(records?.some(({ id }) => id === token.id)).toBe(true);
      }
    }
  }
});

/** Returns the lesson and its exercises, failing when the lesson is absent. */
function readLesson(id: string) {
  const pack = readPilot();
  const lesson = pack.lessons.find((item) => item.id === id);
  if (!lesson) throw new Error(`Missing lesson ${id}.`);
  const exercises = pack.exercises.filter((item) => lesson.exerciseIds.includes(item.id));
  return { pack, lesson, exercises };
}

it('adds the process inspection lesson with three assessed competencies', () => {
  const { pack, lesson, exercises } = readLesson('linux.process-inspection');
  expect(pack.modules.find(({ id }) => id === 'linux.processes')?.lessonIds).toEqual(['linux.process-inspection']);
  expect(lesson).toMatchObject({ moduleId: 'linux.processes', difficulty: 'foundation', prerequisiteIds: [] });
  expect(lesson.competencyIds).toEqual(['linux.list-processes', 'linux.find-process-by-name', 'linux.signal-process']);
  expect(lesson.commandIds).toEqual(['linux.ps', 'linux.pgrep', 'linux.kill']);
  expect(exercises.length).toBeGreaterThanOrEqual(6);
  expect(exercises.length).toBeLessThanOrEqual(8);
  const unaided = exercises.filter(({ type }) => type !== 'guided-typing');
  expect(new Set(unaided.flatMap(({ competencyIds }) => competencyIds))).toEqual(new Set(lesson.competencyIds));
  const types = new Set(exercises.map(({ type }) => type));
  for (const type of ['guided-typing', 'command-recall', 'flag-recall', 'concept-recall'] as const) {
    expect(types.has(type)).toBe(true);
  }
  expect(exercises.find(({ id }) => id === 'linux.recall-kill-default-signal')).toMatchObject({
    type: 'concept-recall', answer: { kind: 'choice', correctOptionId: 'sigterm' },
  });
});

it('adds the addresses and routes lesson covering the remaining exercise types', () => {
  const { pack, lesson, exercises } = readLesson('linux.addresses-routes');
  expect(pack.modules.find(({ id }) => id === 'linux.networking')?.lessonIds)
    .toEqual(['linux.socket-inspection', 'linux.addresses-routes']);
  expect(lesson).toMatchObject({ moduleId: 'linux.networking', position: 1, difficulty: 'foundation', prerequisiteIds: [] });
  expect(lesson.competencyIds).toEqual(['linux.read-addresses', 'linux.read-routes', 'linux.diagnose-no-route']);
  expect(lesson.commandIds).toEqual(['linux.ip']);
  expect(exercises.length).toBeGreaterThanOrEqual(6);
  expect(exercises.length).toBeLessThanOrEqual(8);
  const unaided = exercises.filter(({ type }) => type !== 'guided-typing');
  expect(new Set(unaided.flatMap(({ competencyIds }) => competencyIds))).toEqual(new Set(lesson.competencyIds));
  const types = new Set(exercises.map(({ type }) => type));
  for (const type of ['fill-argument', 'command-correction', 'output-interpretation', 'troubleshooting'] as const) {
    expect(types.has(type)).toBe(true);
  }
  const choice = exercises.find(({ type, answer }: { type: string; answer?: unknown }) =>
    type === 'output-interpretation' && (answer as { kind?: string } | undefined)?.kind === 'choice');
  if (choice?.type !== 'output-interpretation' || !('options' in choice.answer)) throw new Error('Missing route choice.');
  expect(choice.answer.options.length).toBeGreaterThanOrEqual(3);
  const scenario = exercises.find(({ type }) => type === 'troubleshooting');
  if (scenario?.type !== 'troubleshooting') throw new Error('Missing troubleshooting scenario.');
  expect(scenario.steps.length).toBeGreaterThanOrEqual(2);
  expect(scenario.steps.at(-1)?.onCorrect).toMatchObject({ type: 'complete', success: true });
});

it('accepts equivalent command forms a learner may type on a phone', () => {
  const { exercises } = readPilot();
  const accepted = (id: string) => {
    const item = exercises.find((entry) => entry.id === id);
    if (!item || !('answer' in item) || !('canonical' in item.answer)) throw new Error(`Missing typed exercise ${id}.`);
    return [item.answer.canonical, ...item.answer.alternatives];
  };
  const expectations: Record<string, string[]> = {
    'linux.correct-route-get': ['ip r get 192.0.2.10', 'ip route get to 192.0.2.10', 'ip -4 route get 192.0.2.10'],
    'linux.recall-ip-default': ['ip r show default', 'ip r list default', 'ip -4 r list default'],
    'linux.recall-pgrep-exact': ['pgrep --exact --list-full nginx', 'pgrep --list-full --exact nginx'],
    'linux.recall-kill-term': ['kill --signal TERM 4310', 'kill -s 15 4310'],
    'linux.recall-ps-columns': ['ps -o pid,ppid,stat,cmd --pid 4317', 'ps --pid 4317 -o pid,ppid,stat,cmd'],
  };
  for (const [id, forms] of Object.entries(expectations)) {
    for (const form of forms) expect(accepted(id)).toContain(form);
  }
  const correction = exercises.find(({ id }) => id === 'linux.correct-route-get');
  expect(correction?.explanation).not.toContain('lists routes that match the given prefix');
});

it('embeds a valid linked example and the generated input schema in the authoring prompt', () => {
  const prompt = buildLearningAuthoringPrompt();
  expect(prompt).toContain(JSON.stringify(learningPackJsonSchema(), null, 2));
  const match = prompt.match(/<example>\n([\s\S]*?)\n<\/example>/);
  expect(match).not.toBeNull();
  const result = parseLearningPack(JSON.parse(match![1]));
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  expect(validateReferences(result.pack, new Map())).toEqual([]);
  expect(auditLearningPack(result.pack)).toEqual([]);
});

it('seeds the pilot twice without changing records, links or learner history', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'netdrill-pilot-'));
  const db = getDbClient(`file:${join(directory, 'catalog.db')}`);
  try {
    const pilot = readPilot();
    const entities = collectEntities(pilot).length;
    const lesson = pilot.lessons[0].id;
    const exercise = pilot.exercises[0].id;
    expect(await seedLearningContent(db, pilotDirectory)).toEqual({ packs: 1, entities });
    await db.batch([
      { sql: "INSERT INTO learning_attempts (attempt_id, exercise_id, mode, state, created_at, updated_at) VALUES ('attempt', ?, 'recall', '{}', 'then', 'then')", args: [exercise] },
      { sql: "INSERT INTO learning_review_events VALUES ('review', 'attempt', ?, '{}', 'then')", args: [exercise] },
      { sql: "INSERT INTO learning_review_state (exercise_id, due_at, updated_at) VALUES (?, 'tomorrow', 'then')", args: [exercise] },
      { sql: "INSERT INTO learning_lesson_progress VALUES (?, 'started', 'then')", args: [lesson] },
      "UPDATE learning_entities SET updated_at = 'baseline'",
    ], 'write');
    const queries = [
      'SELECT * FROM learning_entities ORDER BY id',
      'SELECT * FROM learning_links ORDER BY from_id, to_id, relation',
      'SELECT * FROM learning_attempts',
      'SELECT * FROM learning_review_events',
      'SELECT * FROM learning_review_state',
      'SELECT * FROM learning_lesson_progress',
    ];
    const before = await db.batch(queries, 'read');
    expect(await seedLearningContent(db, pilotDirectory)).toEqual({ packs: 1, entities });
    const after = await db.batch(queries, 'read');
    expect(after.map(({ rows }) => rows)).toEqual(before.map(({ rows }) => rows));

    writeFileSync(join(directory, 'broken.json'), '{');
    await expect(seedLearningContent(db, directory)).rejects.toThrow('broken.json: Invalid JSON.');
    writeFileSync(join(directory, 'broken.json'), '{}');
    await expect(seedLearningContent(db, directory)).rejects.toThrow('broken.json');
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});


it('reports invalid database configuration without printing connection details', () => {
  const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-learning.ts'], {
    encoding: 'utf8',
    env: { ...process.env, TURSO_DATABASE_URL: 'https://[invalid-test-connection-value' },
  });
  expect(child.status).toBe(1);
  expect(child.stderr.trim()).toBe('Learning seed failed. Check the content and database configuration.');
});
