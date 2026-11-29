import { LEARNING_PACK_FORMAT, learningPackJsonSchema } from './content';

const example = {
  format: LEARNING_PACK_FORMAT,
  topic: { slug: 'linux', title: 'Linux' },
  concepts: [{
    id: 'linux.socket',
    title: 'Socket',
    explanation: 'A socket is an endpoint for communication.',
    example: 'A TCP server accepts connections on a listening socket.',
    misconceptions: ['TCP listeners and established connections represent different socket states.'],
    sourceIds: ['linux.ss-manual'],
  }],
  sources: [{
    id: 'linux.ss-manual',
    title: 'iproute2 ss(8)',
    url: 'https://raw.githubusercontent.com/iproute2/iproute2/v6.19.0/man/man8/ss.8',
    version: 'iproute2 6.19.0',
    platform: 'Linux',
  }],
};

/** Builds the copyable v2 authoring instructions with the current schema and a valid example. */
export function buildLearningAuthoringPrompt(): string {
  return `Author one NetDrill learning pack in formal, technical English.
Topic and learning objectives: [DESCRIBE THE TOPIC AND THE SKILLS TO ASSESS]
Return only JSON conforming to the ${LEARNING_PACK_FORMAT} input schema.

Use stable topic-prefixed entity IDs and stable option, argument, example and scenario-step IDs. Resolve every reference and keep prerequisites acyclic. Use a new exercise ID when modifying assessed behavior after learners have attempted an item.
Provide measurable competencies and teach concepts, command defaults and simple options before combinations, interpretation and diagnosis. For rich commands, aim for 8–15 distinct progressive examples and at least three meaningful use cases and pitfalls where applicable. Label every illustrative result as simulated.
Explain each command token and link flags and arguments to their definitions. Provide unaided assessments for each competency, exact typed answers and verified alternatives, plus simulated observations and authored transitions for troubleshooting.

Technical verification checklist:
- Cite primary manuals for the exact tool versions and operating system. Verify spelling, argument formats, defaults, interactions and permissions.
- Verify representative, read-only commands on test-owned fixtures in disposable Linux where available. Record the tool versions and environment limitations. Use simulated results with plausible states and columns. Never include unrelated host output.
- Check references and answer equivalence, preview the import, and address editorial warnings. Review the material manually before applying it.

<schema>
${JSON.stringify(learningPackJsonSchema(), null, 2)}
</schema>
<example>
${JSON.stringify(example, null, 2)}
</example>`;
}
