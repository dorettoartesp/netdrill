import type { Command, ContentIssue, LearningPack } from './content';

/** Removes paired quotes from a token for the limited editorial comparison. */
function withoutQuotes(token: string): string {
  return token.replace(/^(['"])([\s\S]*)\1$/, '$2');
}

/** Finds example text without a matching authored token explanation. */
function undocumentedTokens(example: Command['examples'][number], commandName: string): string[] {
  const documented = new Set(example.tokens.map(({ token }) => withoutQuotes(token)));
  const flagTokens = new Set(example.tokens.filter(({ type }) => type === 'flag').map(({ token }) => token));
  // Recognize common quoted words and operators for an editorial hint, without parsing shell syntax.
  const tokens = example.command.match(/(?:\\[^\n]|'[^']*'|"(?:\\.|[^"\\])*"|[^\s|;&<>()"'\\])+|[|&;<>]+|[()]/g) ?? [];
  const missing = new Set<string>();
  tokens.forEach((token, index) => {
    const spelling = withoutQuotes(token);
    if ((index === 0 && spelling === commandName) || documented.has(spelling)) return;
    if (/^-[a-z]{2,}$/i.test(spelling)) {
      const unexplained = spelling.slice(1).split('').filter((letter) => !flagTokens.has(letter) && !flagTokens.has(`-${letter}`));
      unexplained.forEach((letter) => missing.add(`-${letter} (in ${token})`));
    } else if (!/^-[a-z]$/i.test(spelling) || !flagTokens.has(spelling.slice(1))) {
      missing.add(token);
    }
  });
  return Array.from(missing);
}

/**
 * Reports nonblocking editorial heuristics for a structurally validated pack.
 *
 * @param pack - The instructional material to review.
 * @returns Suggestions for manual review, including source and example coverage.
 */
export function auditLearningPack(pack: LearningPack): ContentIssue[] {
  const warnings: ContentIssue[] = [];
  /** Adds an editorial warning to the report. */
  const warn = (path: string, code: string, message: string) => {
    warnings.push({ path, code, message });
  };

  for (const collection of ['concepts', 'procedures', 'commands'] as const) {
    pack[collection].forEach(({ sourceIds }, index) => {
      if (!sourceIds.length) {
        warn(`${collection}[${index}].sourceIds`, 'missing-sources', 'Add authoritative citations and verify the material against the stated version and platform.');
      }
    });
  }

  pack.commands.forEach((command, index) => {
    const path = `commands[${index}]`;
    if (command.description.length < 40) {
      warn(`${path}.description`, 'short-description', 'Consider adding context about when and why to use this command.');
    }
    const distinctCommands = new Set(command.examples.map((example) => example.command.trim()));
    if (!distinctCommands.size || (distinctCommands.size < 8 && !command.exampleCountRationale)) {
      warn(`${path}.examples`, 'example-count', 'Review progressive example coverage. Aim for 8–15 meaningful examples for rich commands or justify fewer.');
    }
    command.examples.forEach((example, exampleIndex) => {
      const examplePath = `${path}.examples[${exampleIndex}]`;
      if (example.interpretation.length < 25) {
        warn(`${examplePath}.interpretation`, 'weak-interpretation', 'Explain what the expected result means for the scenario.');
      }
      const missing = undocumentedTokens(example, command.name);
      if (missing.length) {
        warn(`${examplePath}.tokens`, 'undocumented-token', `Review tokens without authored explanations: ${missing.join(', ')}.`);
      }
    });
  });
  return warnings;
}
