# NetDrill v2 learning pack prompt

Copy the instructions below and provide the [JSON Schema](../docs/api/learning-pack.schema.json) and [socket inspection pilot](../content/v2/linux-networking.json) as references. The application prompt builder in `src/lib/learning/authoring.ts` embeds the current schema and a minimal linked example.

```text
Author one netdrill.pack/v2 learning pack in formal, technical English.
Topic and learning objectives: [DESCRIBE THE TOPIC AND THE SKILLS TO ASSESS]
Return only JSON conforming to the provided schema.

Use stable topic-prefixed IDs and resolve all references. Give each lesson measurable competencies and at least one unaided assessment per competency. Teach concepts and tool defaults first, then individual options, combinations and realistic diagnostic decisions. For rich commands, aim for 8–15 distinct progressive examples and at least three useful cases and pitfalls where applicable.

Explain every example token and bind flags and arguments to their definitions. Include exact typed answers or deliberately verified alternatives. Use stable step IDs, meaningful observations, and explicit transitions and outcomes for simulated diagnostics. Mark illustrative output as simulated.

Technical verification:
1. Cite the primary manual and exact version for each tool. Check defaults, option interactions, argument syntax, permissions, and output columns.
2. Verify representative, read-only commands against test-owned fixtures in disposable Linux where available. Record environment limits and capture only fixture observations.
3. Validate the structure and references. Preview the import and review the editorial warnings before applying the pack.
```

See the [authoring runbook](../docs/runbooks/content-authoring-v2.md) for verification and seeding. For a v1 command-centric pack, use the copyable prompt on the existing `/import` screen.
