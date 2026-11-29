import { describe, expect, it } from 'vitest';
import { learningPackSchema } from '../src/lib/learning/content';
import { collectEntities, validateReferences } from '../src/lib/learning/references';
import { learningPackFixture } from './fixtures/learning';

/** Returns mutable, structurally valid content for reference tests. */
function packFixture() {
  return learningPackSchema.parse(learningPackFixture());
}

/** Builds a parsed catalog for a second topic with the same instructional material. */
function otherTopic() {
  return learningPackSchema.parse(JSON.parse(JSON.stringify(learningPackFixture())
    .replaceAll('"linux.', '"networking.').replace('"slug":"linux"', '"slug":"networking"')));
}

/** Creates an index from catalog records as storage returns them. */
function catalog(...packs: ReturnType<typeof packFixture>[]) {
  return new Map(packs.flatMap(collectEntities).map((entity) => [entity.id, entity]));
}

/** Returns a simulated troubleshooting step with one optional onward transition. */
function scenarioStep(id: string, nextStepId?: string) {
  return {
    id, prompt: 'Identify the bind address.', observation: '127.0.0.1:8080',
    answer: { canonical: '127.0.0.1', alternatives: [], normalization: 'trim' as const },
    onCorrect: { type: 'complete' as const, success: true, feedback: 'The address is loopback.' },
    onIncorrect: nextStepId
      ? { type: 'continue' as const, nextStepId, feedback: 'Inspect the address column.' }
      : { type: 'complete' as const, success: false, feedback: 'Review the bind address.' },
  };
}

/** Replaces the fixture exercise with a scenario that uses the supplied steps. */
function scenarioPack(...steps: ReturnType<typeof scenarioStep>[]) {
  const pack = packFixture();
  pack.exercises[0] = { ...pack.exercises[0], type: 'troubleshooting', steps };
  return pack;
}

describe('learning catalog references', () => {
  it('collects every entity using the topic slug as its catalog key', () => {
    const pack = packFixture();
    const records = collectEntities(pack);
    expect(records).toHaveLength(9);
    expect(records).toContainEqual({ id: 'linux', kind: 'topic', topic: 'linux', body: pack.topic });
    expect(records).toContainEqual({ id: 'linux.ss', kind: 'command', topic: 'linux', body: pack.commands[0] });
  });

  it('accepts a fully linked pack', () => {
    expect(validateReferences(packFixture(), new Map())).toEqual([]);
  });

  it('accepts references and authored token bindings across topics', () => {
    const pack = packFixture();
    const other = otherTopic();
    pack.lessons[0].prerequisiteIds = ['networking.socket-inspection'];
    pack.competencies[0].prerequisiteIds = ['networking.identify-listeners'];
    pack.commands[0].examples[0].tokens.push({
      type: 'argument', id: 'filter', commandId: 'networking.ss', token: 'sport = :8080',
      explanation: 'Selects the local service port.',
    });
    expect(validateReferences(pack, catalog(other))).toEqual([]);
  });

  it('reports missing and wrong-kind references at their authored paths', () => {
    const pack = packFixture();
    pack.modules[0].lessonIds = ['linux.inspect-local-listeners'];
    const lesson = pack.lessons[0];
    lesson.moduleId = 'linux.missing';
    lesson.competencyIds = ['linux.socket'];
    lesson.conceptIds = ['linux.missing'];
    lesson.commandIds = ['linux.missing'];
    lesson.exerciseIds = ['linux.ss'];
    lesson.sections.push(
      { type: 'practice', exerciseId: 'linux.missing' },
      { type: 'procedure', procedureId: 'linux.ss' },
      { type: 'concept', conceptId: 'linux.missing' },
      { type: 'worked-example', commandId: 'linux.missing', exampleId: 'missing' },
      { type: 'worked-example', commandId: 'linux.ss', exampleId: 'missing' },
    );
    pack.commands[0].sourceIds = ['linux.socket'];
    pack.commands[0].conceptIds = ['linux.missing'];
    pack.concepts[0].sourceIds = ['linux.missing'];
    pack.procedures[0].sourceIds = ['linux.missing'];
    pack.exercises[0].competencyIds = ['linux.missing'];
    pack.exercises[0].learningIds = ['linux.ss-manual'];
    expect(validateReferences(pack, new Map()).map(({ path }) => path).sort()).toEqual([
      'commands[0].conceptIds[0]', 'commands[0].sourceIds[0]', 'concepts[0].sourceIds[0]',
      'exercises[0].competencyIds[0]', 'exercises[0].learningIds[0]', 'lessons[0].commandIds[0]',
      'lessons[0].competencyIds[0]', 'lessons[0].conceptIds[0]', 'lessons[0].exerciseIds[0]',
      'lessons[0].moduleId', 'lessons[0].sections[5].exerciseId', 'lessons[0].sections[6].procedureId',
      'lessons[0].sections[7].conceptId', 'lessons[0].sections[8].commandId', 'lessons[0].sections[9].exampleId',
      'modules[0].lessonIds[0]', 'procedures[0].sourceIds[0]',
    ]);
  });

  it('rejects a lesson listed by a module other than its authored parent', () => {
    const pack = packFixture();
    pack.modules.push({ ...pack.modules[0], id: 'linux.other-module' });
    expect(validateReferences(pack, new Map())).toContainEqual(expect.objectContaining({
      path: 'modules[1].lessonIds[0]', code: 'module-mismatch',
    }));
  });

  it('allows a lesson to name a parent module that does not list it', () => {
    const pack = packFixture();
    pack.modules[0].lessonIds = [];
    expect(validateReferences(pack, new Map())).toEqual([]);
  });

  it('rejects updates that invalidate retained lesson examples or composite command bindings', () => {
    const original = packFixture();
    const other = otherTopic();
    const section = other.lessons[0].sections[2];
    if (section.type !== 'worked-example') throw new Error('Invalid fixture.');
    section.commandId = 'linux.ss';
    const originalToken = other.commands[0].examples[0].tokens[0];
    if (originalToken.type !== 'flag') throw new Error('Invalid fixture.');
    originalToken.commandId = 'linux.ss';
    const pack = packFixture();
    pack.lessons = [];
    pack.commands[0].examples = [];
    pack.commands[0].flags = [];
    expect(validateReferences(pack, catalog(original, other))).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'catalog[linux.socket-inspection].sections[2].exampleId' }),
      expect.objectContaining({ path: 'catalog[networking.socket-inspection].sections[2].exampleId' }),
      expect.objectContaining({ path: 'catalog[networking.ss].examples[0].tokens[0].id' }),
    ]));
  });

  it('rejects incoming IDs that would change the kind of an existing entity', () => {
    const pack = packFixture();
    const existing = catalog(packFixture());
    const command = existing.get('linux.ss')!;
    existing.set(command.id, { ...command, kind: 'concept' });
    expect(validateReferences(pack, existing)).toContainEqual(expect.objectContaining({
      path: 'commands[0].id', code: 'identity-conflict',
    }));
  });

  it('rejects duplicate local IDs and unresolved option, argument and command bindings', () => {
    const pack = packFixture();
    const command = pack.commands[0];
    command.flags[0].argumentId = 'missing';
    command.flags.push(command.flags[0]);
    command.arguments.push(command.arguments[0]);
    command.examples.push({ ...command.examples[0], tokens: [] });
    command.examples[0].tokens.push(
      { type: 'flag', id: 'missing', token: 'x', explanation: 'Missing flag.' },
      { type: 'argument', id: 'missing', token: 'x', explanation: 'Missing argument.' },
      { type: 'flag', id: 'listening', commandId: 'linux.socket', token: '-l', explanation: 'Wrong command.' },
      { type: 'literal', token: '|', explanation: 'Separates commands.' },
    );
    expect(validateReferences(pack, new Map()).map(({ path }) => path).sort()).toEqual([
      'commands[0].arguments[1].id', 'commands[0].examples[0].tokens[1].id',
      'commands[0].examples[0].tokens[2].id', 'commands[0].examples[0].tokens[3].commandId',
      'commands[0].examples[1].id', 'commands[0].flags[0].argumentId', 'commands[0].flags[1].argumentId',
      'commands[0].flags[1].id',
    ]);
  });

  it('rejects prerequisite cycles within a pack and across retained records', () => {
    const pack = packFixture();
    const other = otherTopic();
    pack.lessons[0].prerequisiteIds = ['networking.socket-inspection'];
    other.lessons[0].prerequisiteIds = ['linux.socket-inspection'];
    pack.competencies[0].prerequisiteIds = ['linux.second-skill'];
    pack.competencies.push({ ...pack.competencies[0], id: 'linux.second-skill', prerequisiteIds: ['linux.identify-listeners'] });
    expect(validateReferences(pack, catalog(other))).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'lessons[0].prerequisiteIds[0]', code: 'prerequisite-cycle' }),
      expect.objectContaining({ path: expect.stringMatching(/^competencies\[\d+\]/), code: 'prerequisite-cycle' }),
    ]));
  });

  it('uses the replacement version of a record when checking prerequisites', () => {
    const pack = packFixture();
    const other = otherTopic();
    const original = packFixture();
    original.lessons[0].prerequisiteIds = ['networking.socket-inspection'];
    other.lessons[0].prerequisiteIds = ['linux.socket-inspection'];
    expect(validateReferences(pack, catalog(original, other))).toEqual([]);
  });

  it('rejects missing and wrong-kind prerequisite targets', () => {
    const pack = packFixture();
    pack.lessons[0].prerequisiteIds = ['linux.identify-listeners'];
    pack.competencies[0].prerequisiteIds = ['linux.missing'];
    expect(validateReferences(pack, new Map()).map(({ path }) => path).sort()).toEqual([
      'competencies[0].prerequisiteIds[0]', 'lessons[0].prerequisiteIds[0]',
    ]);
  });

  it('accepts scenario branches that converge on a terminal step', () => {
    const pack = scenarioPack(scenarioStep('first', 'last'), scenarioStep('middle', 'last'), scenarioStep('last'));
    const exercise = pack.exercises[0];
    if (exercise.type !== 'troubleshooting') throw new Error('Invalid fixture.');
    exercise.steps[0].onCorrect = { type: 'continue', nextStepId: 'middle', feedback: 'Check the next observation.' };
    expect(validateReferences(pack, new Map())).toEqual([]);
  });

  it('rejects invalid, unreachable and cyclic scenario paths, including an unreachable cycle', () => {
    const pack = scenarioPack(
      scenarioStep('first', 'missing'),
      scenarioStep('isolated', 'isolated'),
      scenarioStep('isolated'),
    );
    expect(validateReferences(pack, new Map())).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'exercises[0].steps[0].onIncorrect.nextStepId', code: 'unknown-reference' }),
      expect.objectContaining({ path: 'exercises[0].steps[1].onIncorrect.nextStepId', code: 'scenario-cycle' }),
      expect.objectContaining({ path: 'exercises[0].steps[1].id', code: 'unreachable-step' }),
      expect.objectContaining({ path: 'exercises[0].steps[2].id', code: 'duplicate-local-id' }),
    ]));
  });
});
