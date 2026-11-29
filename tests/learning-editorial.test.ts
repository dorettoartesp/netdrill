import { describe, expect, it } from 'vitest';
import { learningPackSchema } from '../src/lib/learning/content';
import { auditLearningPack } from '../src/lib/learning/editorial';
import { learningPackFixture } from './fixtures/learning';

describe('learning editorial audit', () => {
  it('reports missing citations, weak prose, limited progression and undocumented example tokens', () => {
    const pack = learningPackSchema.parse(learningPackFixture());
    const command = pack.commands[0];
    command.sourceIds = [];
    command.description = 'Inspect.';
    command.examples[0].interpretation = 'Read it.';
    pack.concepts[0].sourceIds = [];
    pack.procedures[0].sourceIds = [];
    const issues = auditLearningPack(pack);
    expect(issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'missing-sources', path: 'commands[0].sourceIds' }),
      expect.objectContaining({ code: 'missing-sources', path: 'concepts[0].sourceIds' }),
      expect.objectContaining({ code: 'missing-sources', path: 'procedures[0].sourceIds' }),
      expect.objectContaining({ code: 'short-description', path: 'commands[0].description' }),
      expect.objectContaining({ code: 'weak-interpretation', path: 'commands[0].examples[0].interpretation' }),
      expect.objectContaining({ code: 'example-count', path: 'commands[0].examples' }),
      expect.objectContaining({ code: 'undocumented-token', path: 'commands[0].examples[0].tokens' }),
    ]));
  });

  it('reports insufficient progression when examples repeat the same command text', () => {
    const pack = learningPackSchema.parse(learningPackFixture());
    const command = pack.commands[0];
    const example = command.examples[0];
    command.examples = Array.from({ length: 8 }, (_, index) => ({
      ...example, id: `sample-${index}`, command: index === 0 ? example.command : `  ${example.command}  `,
    }));
    expect(auditLearningPack(pack)).toContainEqual(expect.objectContaining({
      code: 'example-count', path: 'commands[0].examples',
    }));
  });

  it('accepts a justified reduced example count with authored explanations', () => {
    const pack = learningPackSchema.parse(learningPackFixture());
    const command = pack.commands[0];
    command.exampleCountRationale = 'This example introduces the listener-only view; other socket states are taught separately.';
    command.examples[0].command = 'ss -l';
    expect(auditLearningPack(pack).map(({ code }) => code)).not.toContain('example-count');
    expect(auditLearningPack(pack).map(({ code }) => code)).not.toContain('undocumented-token');
  });

  it('understands authored compound, quoted and shell operator tokens without executing a command', () => {
    const pack = learningPackSchema.parse(learningPackFixture());
    const example = pack.commands[0].examples[0];
    example.command = "ss -lt 'sport = :8080' | cat";
    example.tokens.push(
      { type: 'flag', id: 'tcp', token: 't', explanation: 'Selects TCP.' },
      { type: 'argument', id: 'filter', token: 'sport = :8080', explanation: 'Selects the service port.' },
      { type: 'literal', token: '|', explanation: 'Pipes the observation to the next command.' },
      { type: 'literal', token: 'cat', explanation: 'Copies the observed lines.' },
    );
    expect(auditLearningPack(pack).map(({ code }) => code)).not.toContain('undocumented-token');
  });
});
