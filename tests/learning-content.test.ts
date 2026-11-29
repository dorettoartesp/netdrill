import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { learningPackJsonSchema, parseLearningPack } from '@/lib/learning/content';
import { learningPackFixture } from './fixtures/learning';

type Fixture = ReturnType<typeof learningPackFixture>;

describe('learning content contract', () => {
  it('parses a linked pack with verbatim answers and simulated execution by default', () => {
    const result = parseLearningPack(learningPackFixture());
    expect(result).toMatchObject({
      ok: true,
      pack: {
        format: 'netdrill.pack/v2',
        exercises: [{
          executionMode: 'simulated',
          answer: { canonical: ' ss -lt\n', alternatives: ['ss -l -t  '], normalization: 'exact' },
        }],
      },
    });
  });

  it('accepts omitted collections and a command without flags', () => {
    const pack = learningPackFixture();
    expect(parseLearningPack({
      format: pack.format, topic: pack.topic, commands: [{ ...pack.commands[0], flags: [] }],
    })).toMatchObject({ ok: true, pack: { modules: [], exercises: [], commands: [{ flags: [] }] } });
  });

  it.each<[string, (pack: Fixture) => void, string]>([
    ['command default behavior', (p) => { Reflect.deleteProperty(p.commands[0], 'defaultBehavior'); }, 'commands[0].defaultBehavior'],
    ['exercise explanation', (p) => { Reflect.deleteProperty(p.exercises[0], 'explanation'); }, 'exercises[0].explanation'],
    ['flag purpose', (p) => { Reflect.deleteProperty(p.commands[0].flags[0], 'purpose'); }, 'commands[0].flags[0].purpose'],
    ['argument format', (p) => { Reflect.deleteProperty(p.commands[0].arguments[0], 'format'); }, 'commands[0].arguments[0].format'],
    ['invalid exercise type', (p) => { p.exercises[0].type = 'shell'; }, 'exercises[0].type'],
    ['duplicate global id', (p) => { p.commands[0].id = p.concepts[0].id; }, 'commands[0].id'],
    ['foreign entity prefix', (p) => { p.commands[0].id = 'other.ss'; }, 'commands[0].id'],
    ['invalid source URL', (p) => { p.sources[0].url = 'ss manual'; }, 'sources[0].url'],
    ['unsafe source URL', (p) => { p.sources[0].url = 'javascript:submit()'; }, 'sources[0].url'],
    ['non-simulated execution', (p) => { Object.assign(p.exercises[0], { executionMode: 'real' }); }, 'exercises[0].executionMode'],
    ['case-folded command recall', (p) => { p.exercises[0].answer.normalization = 'case-insensitive-trim'; }, 'exercises[0].answer.normalization'],
    ['case-folded flag recall', (p) => { p.exercises[0].type = 'flag-recall'; p.exercises[0].answer.normalization = 'case-insensitive-trim'; }, 'exercises[0].answer.normalization'],
    ['empty accepted answers', (p) => { p.exercises[0].answer.canonical = ' '; p.exercises[0].answer.alternatives = []; }, 'exercises[0].answer.canonical'],
    ['unknown nested key', (p) => { Object.assign(p.commands[0].flags[0], { undocumented: true }); }, 'commands[0].flags[0]'],
  ])('locates %s at its field path', (_label, mutate, path) => {
    const pack = learningPackFixture();
    mutate(pack);
    expect(parseLearningPack(pack)).toMatchObject({
      ok: false, issues: expect.arrayContaining([expect.objectContaining({ path, code: expect.any(String) })]),
    });
  });

  it('rejects a pack with no learning entities', () => {
    expect(parseLearningPack({ format: 'netdrill.pack/v2', topic: { slug: 'linux', title: 'Linux' } }))
      .toMatchObject({ ok: false, issues: [{ path: '', code: expect.any(String) }] });
  });

  it.each(['guided-typing', 'fill-argument', 'command-correction'])('accepts typed answers for %s', (type) => {
    const pack = learningPackFixture();
    pack.exercises[0].type = type;
    expect(parseLearningPack(pack)).toMatchObject({ ok: true });
  });

  it('accepts declared case folding for concept recall', () => {
    const pack = learningPackFixture();
    pack.exercises[0].type = 'concept-recall';
    pack.exercises[0].answer = {
      canonical: 'Loopback', alternatives: ['local-only bind'], normalization: 'case-insensitive-trim',
    };
    expect(parseLearningPack(pack)).toMatchObject({ ok: true });
  });

  it('limits choice and self-assessment answers to interpretation and troubleshooting', () => {
    const pack = learningPackFixture();
    const exercise = pack.exercises[0];
    const choice = {
      kind: 'choice', options: [{ id: 'local', text: 'Loopback' }, { id: 'any', text: 'Wildcard' }],
      correctOptionId: 'local',
    };
    const rubric = { kind: 'self-assessed', rubric: ['Identify a loopback-only bind.'] };
    const withAnswer = (type: string, answer: unknown) => ({
      ...pack,
      exercises: [{ ...exercise, type, answer, ...(type === 'output-interpretation' && { observation: 'LISTEN 127.0.0.1:8080' }) }],
    });
    expect(parseLearningPack(withAnswer('output-interpretation', choice))).toMatchObject({ ok: true });
    expect(parseLearningPack(withAnswer('concept-recall', rubric))).toMatchObject({ ok: true });
    expect(parseLearningPack(withAnswer('command-recall', choice))).toMatchObject({ ok: false });
    expect(parseLearningPack(withAnswer('output-interpretation', { ...choice, options: [] })))
      .toMatchObject({ ok: false });
  });

  it('requires observed output for interpretation', () => {
    const pack = learningPackFixture();
    pack.exercises[0].type = 'output-interpretation';
    expect(parseLearningPack(pack)).toMatchObject({
      ok: false, issues: expect.arrayContaining([expect.objectContaining({ path: 'exercises[0].observation' })]),
    });
  });

  it('locates a missing correct option in a choice answer', () => {
    const pack = learningPackFixture();
    const answer = {
      kind: 'choice', options: [{ id: 'local', text: 'Loopback' }, { id: 'any', text: 'Wildcard' }],
      correctOptionId: 'missing',
    };
    const exercise = { ...pack.exercises[0], type: 'concept-recall', answer };
    expect(parseLearningPack({ ...pack, exercises: [exercise] })).toMatchObject({
      ok: false, issues: expect.arrayContaining([expect.objectContaining({ path: 'exercises[0].answer.correctOptionId' })]),
    });
  });

  it('locates duplicate choice IDs inside troubleshooting steps', () => {
    const pack = learningPackFixture();
    const { answer: _answer, ...exercise } = pack.exercises[0];
    const scenario = {
      ...exercise, type: 'troubleshooting',
      steps: [{
        id: 'inspect', prompt: 'Identify the bind address.', observation: 'LISTEN 127.0.0.1:8080',
        answer: {
          kind: 'choice', options: [{ id: 'local', text: 'Loopback' }, { id: 'local', text: 'Wildcard' }],
          correctOptionId: 'local',
        },
        onCorrect: { type: 'complete', success: true, feedback: 'The address is loopback.' },
        onIncorrect: { type: 'complete', success: false, feedback: 'Check the local address column.' },
      }],
    };
    expect(parseLearningPack({ ...pack, exercises: [scenario] })).toMatchObject({
      ok: false, issues: expect.arrayContaining([expect.objectContaining({ path: 'exercises[0].steps[0].answer.options[1].id' })]),
    });
  });

  it('represents troubleshooting through authored steps and terminal outcomes', () => {
    const pack = learningPackFixture();
    const { answer, ...exercise } = pack.exercises[0];
    const completed = { type: 'complete', success: true, feedback: 'The bind address is loopback.' };
    const retry = { type: 'complete', success: false, feedback: 'Check the local address column.' };
    const scenario = {
      ...exercise, type: 'troubleshooting',
      steps: [{
        id: 'inspect', prompt: 'Read the local address.', observation: 'LISTEN 127.0.0.1:8080',
        answer: { ...answer, canonical: '127.0.0.1', alternatives: [] },
        onCorrect: { type: 'continue', nextStepId: 'interpret', feedback: 'The address is 127.0.0.1.' },
        onIncorrect: retry,
      }, {
        id: 'interpret', prompt: 'Can a remote host connect directly?', observation: 'The service binds to loopback.',
        answer: { kind: 'self-assessed', rubric: ['Explain that loopback accepts only local connections.'] },
        onCorrect: completed, onIncorrect: retry,
      }],
    };
    expect(parseLearningPack({ ...pack, exercises: [scenario] })).toMatchObject({ ok: true });
    Reflect.deleteProperty(scenario.steps[0].onCorrect, 'nextStepId');
    expect(parseLearningPack({ ...pack, exercises: [scenario] })).toMatchObject({
      ok: false, issues: expect.arrayContaining([expect.objectContaining({ path: 'exercises[0].steps[0].onCorrect.nextStepId' })]),
    });
  });

  it('exports the strict input contract and keeps both schema versions documented', () => {
    const schema = learningPackJsonSchema();
    expect(schema).toMatchObject({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      additionalProperties: false,
      required: ['format', 'topic'],
      properties: { format: { const: 'netdrill.pack/v2' }, commands: { type: 'array' } },
    });
    expect(JSON.parse(readFileSync('docs/api/learning-pack.schema.json', 'utf8'))).toEqual(schema);
    expect(JSON.parse(readFileSync('docs/api/pack.schema.json', 'utf8')))
      .toMatchObject({ properties: { format: { const: 'netdrill.pack/v1' } } });
  });

  it('accepts the documented minimal example', () => {
    const example: unknown = JSON.parse(readFileSync('docs/api/learning-pack.example.json', 'utf8'));
    expect(parseLearningPack(example)).toMatchObject({ ok: true });
  });
});
