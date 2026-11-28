# NetDrill 2.0 — Technical Microlearning Platform

- Date: 2026-11-28
- Status: Proposed; pending owner approval of this specification
- Supersedes: the command-only learning model, not the repository's engineering governance

## 1. Intent

NetDrill shall help infrastructure and software professionals understand, construct, apply and retain technical knowledge. The central learning unit is a competency, not an isolated string to memorize. Preserve the fast terminal-based typing workflow and spaced repetition that distinguish NetDrill.

Success means the learner can explain why a command is appropriate, choose and combine its options, interpret realistic output, diagnose a failure, and recall the syntax later without consulting the answer.

## 2. Decisions and alternatives

- A: Enrich existing command packs without changing the learning model. Low effort, but does not support conceptual learning, progression or differentiated assessment.
- B: Build a structured microlearning platform around concepts, commands, practical exercises and competency-based progression. Owner accepted this direction.
- C: Build a full real-execution laboratory platform now. High infrastructure and operational cost. Owner accepted a hybrid direction: simulated exercises first, real isolated labs later.
- Curriculum: recommendations and prerequisites are advisory; the owner explicitly chose unrestricted navigation.
- Data migration: the owner explicitly permits rebuilding existing questions and destructive migration if necessary. Backward compatibility with existing packs and historical progress is not mandatory. Prefer a simple coherent schema; any reset must be explicit and scoped to NetDrill data, not performed as an incidental deploy.
- Proposed engineering defaults: retain Next.js, React, TypeScript, Zod, libSQL/Turso, Vercel, and JSON content authoring. Keep code, UI, and repository documentation in English as required by AGENTS.md. No paid AI inference or lab infrastructure is required for this release.

## 3. Product scope

The four primary capabilities are Learn, Practice, Review and Reference.

Learn: browse disciplines, modules, lessons and competencies; resume a recommended lesson; study any lesson regardless of prerequisites. A lesson contains a measurable learning objective, prior concepts, contextual explanation, worked examples, guided practice and assessment.

Practice: select a topic, lesson, command, concept or weak competency; choose guided typing, unaided recall, syntax construction, flag recall, output interpretation, command correction, or troubleshooting exercises. Preserve the current typing workflow and control command `:done` across desktop and mobile.

Review: build a session from due items, mistakes and new material according to the learner's selected topics and time budget. A learner may deliberately practice a future-due item, but scheduled reviews and voluntary practice must be distinguishable.

Reference: search commands, flags, arguments, concepts and procedures; show official source references, related material, risks, usage examples and direct links to practice. Reference access remains independent of curriculum completion.

Non-goals for the initial release: real shell execution, remote sandboxes, multi-tenant lab orchestration, paid inference, public learner rankings, course certification or rebuilding the application framework.

## 4. Curriculum and instructional design

Hierarchy: discipline (topic) → module → lesson. A competency is an independently assessable skill referenced by lessons and exercises; it may be shared across lessons. Concepts and command references are reusable and may be linked across topics. Prerequisites form a directed acyclic recommendation graph, never an access-control mechanism. Lessons have a stable sequence and difficulty: foundation, intermediate, advanced.

Example: Linux → Networking → Socket inspection. Concepts: socket, TCP, UDP, bind addresses, listening vs established. Commands: ss and lsof. Competencies: identify listeners, identify owning processes, distinguish bind addresses, filter by port and state, diagnose inaccessible service. Integrated scenario: investigate an API that listens on loopback rather than a reachable interface.

First exposure presents context and conceptual explanation by default before guided practice. Learners can skip directly to practice. Review opens with the prompt and no answer, hints, flag breakdown or revealing output; show explanatory feedback after submission according to the exercise's policy. A learner can leave recall mode to study, but an assisted attempt cannot count as an unaided success.

A lesson must explain what problem it solves, why the technique works, what assumptions apply, what the learner should observe, and when the technique is unsuitable. Teach defaults, then one option at a time, then combinations, filtering, interpretation and integrated scenarios. Avoid long memorization-only strings; use short progressive examples and preserve advanced commands as reference where appropriate.

## 5. Content contract (proposed netdrill.pack/v2)

A versioned pack contains a topic and collections of modules, lessons, competencies, concepts, commands, procedures and exercises. Cross-topic references use globally stable IDs. The authoring schema is defined in Zod and exported as JSON Schema. Suggested logical fields:

| Entity | Required instructional data |
| --- | --- |
| Module | id, title, description, position, lesson references |
| Lesson | id, module, objectives, difficulty, prerequisites, concept and command references, ordered learning sections, exercise references |
| Competency | id, title, measurable outcome, prerequisite references |
| Concept | id, title, explanation, concrete example, misconceptions, references |
| Command | id, name, summary, synopsis, default behavior, contextual description, platform/version scope, flags, arguments, examples, pitfalls, related concepts, references |
| Flag/option | id within command, exact forms/aliases, argument semantics (if any), default or absence behavior, purpose, when/why, examples, interactions, constraints |
| Argument | id within command, syntax, accepted values/format/units, requiredness, examples |
| Worked example | id, title, scenario, exact command/block, explanation of each relevant token, expected output or no-output behavior, interpretation, difficulty, risks |
| Procedure | id, scenario, goal, ordered steps, purpose and interpretation per step, preconditions, expected outcomes, safety/recovery notes where applicable |
| Exercise | id, type, prompt, competency references, difficulty, answer specification, hints, explanation, related learning references |
| Source | title, URL, applicable version/platform, optional verification date |

Represent command options as authored semantic data rather than inferring their meaning from letters. A worked example references specific option/argument IDs with contextual token explanations; a composite command may contain multiple command segments and shell operators. Preserve ordering and quoting. Output samples are labeled illustrative unless captured from a stated environment. Use cases must include a realistic situation and an actionable diagnostic or operational decision.

Content quality rules: all material in English; no invented flags; cite authoritative docs and applicable versions; flag descriptions must explain effect and application, not just expand the abbreviation. Aim for 8–15 progressive examples for sufficiently rich commands, at least three real use cases and three pitfalls when meaningful. Simple commands may justify fewer; do not manufacture redundant examples. Each exercise has a meaningful scenario, answer explanation and linked competency. Dangerous operations require explicit prerequisites, side effects and recovery guidance.

Structural validation checks schema, unique IDs, required content, reference integrity and prerequisite cycles. Editorial checks report insufficient coverage, missing examples, undocumented options, weak output explanations and missing references. Automated checks cannot prove technical truth; manual source review and representative command verification are required. Import preview reports errors, warnings and changes before committing.

## 6. Assessment and retention

Use explicit discriminated exercise types:
- guided-typing and command-recall: typed response; canonical answer and authored alternatives or a narrowly scoped, command-aware normalization rule.
- flag-recall and fill-argument: typed token/value; exact accepted forms with normalization appropriate to the command.
- concept-recall and output-interpretation: typed short answer with authored accepted equivalents; structured selection is permitted when it tests interpretation rather than command recognition. Open-ended responses may be self-assessed with a rubric, not falsely marked correct by keyword matches.
- command-correction: typed corrected command or block.
- troubleshooting: scenario with observations, sequential diagnostic prompts and authored branching/outcomes. No real execution claim.

Default to typed recall. Do not globally reorder flags, lowercase shell commands, remove quotes, or treat arbitrary equivalent-looking shell strings as semantically equivalent. No executing user input in the application server. Reuse compareBlock for strict exercises where appropriate. All modes share a control-command dispatcher; maintain ordinary multiline editing.

Keep SM-2 initially rather than introduce a new scheduler. Existing implementation always records grade 5 after a successful blind response; change this to a documented grading policy derived from observable recall behavior. Proposed grades: 5 first unaided correct answer; 4 minor error followed by unaided success; 3 multiple unaided attempts before correct answer; 2 answer shown or meaningful hint used; 1 repeated failures; 0 explicit no recall. Grades 0–2 schedule relearning/early review; guided typing alone never increases recall mastery. Store one scheduled review outcome per exercise review event with idempotency against duplicate submissions. Save failure must not silently advance progress. Keep voluntary practice outcomes separate from scheduled review state.

Track competency evidence separately from lesson completion and scheduling. Assess conceptual knowledge, syntax, options/arguments, output interpretation, diagnostics and retention only where relevant to that competency. Report unassessed dimensions as unknown, not zero or an arbitrary percentage. Proposed MVP: counts of correct unaided attempts, recent accuracy, last successful review and due status; mastery labels derived transparently from observed evidence. Do not present arbitrary percentages as validated mastery estimates.

## 7. Recommendation and sessions

Recommendations favor overdue items, demonstrated weaknesses and the next lesson within a chosen module whose prerequisite knowledge is reasonably evidenced. Missing prerequisites are advisory with links to supporting lessons. Learners may override recommendations, select multiple topics, choose a single exercise or browse the entire catalog. Never lock content.

Proposed configurable session presets: 15, 30, 45, 60 minutes or untimed; default allocation 50% due review, 30% targeted practice and 20% new learning. If a bucket is empty, reallocate to eligible work; these are approximate time budgets, not rigid timer boundaries. Interleave learned items across topics where selected, but teach new concepts in meaningful order. Do not insert future-due items into scheduled review merely to fill time.

## 8. Technical design and data reset

Retain the current deployment stack. Separate catalog/authoring, curriculum, learning session, assessment, recommendation and scheduling as domain modules inside the existing application (not microservices). Content entities may retain JSON bodies with indexed relational identifiers, relationships and metadata; avoid a separate physical table for each nested flag if unnecessary. Persist curriculum structure, exercise identity, review state, attempts and lesson progress. Derive competency summaries from recorded evidence. Server owns validated progress writes and review scheduling.

Current schema v2 stores only command/procedure documents and derived drills; current pack v1 cannot represent the complete curriculum. Introduce a new schema and pack version. Because the owner permits reconstruction, a clean rebuild of legacy content/progress is acceptable when simpler than migration. The reset must be a dedicated, documented, explicitly invoked operation, guarded by environment and confirmation; normal startup/deployment must not silently drop tables. In production, identify the target database, confirm reset intent, and optionally export a recovery snapshot before resetting. Use idempotent seed/import with stable IDs. Preserve progress for unchanged exercise IDs across subsequent v2 content updates; materially changed assessment semantics require a new exercise ID or documented reset policy. Validate a complete pack before applying writes; do not silently remove absent records. No requirement to retain old questions or implement a v1 importer.

## 9. Future lab boundary

The initial exercise model includes an optional execution mode (simulated by default). Reserve an extensible lab specification reference for future real-execution exercises, without implementing provisioning or deployment now. Simulated results are authored and explicitly labeled. A later lab service must run outside Vercel, with isolated disposable sandboxes, resource quotas, network restrictions, lifecycle cleanup, and server-side goal verification. No production secrets or host access. Real lab architecture and threat model require a separate approved design.

## 10. Delivery slices and acceptance

1. Content foundation: schema, representative pack, content-quality audit, import/export contracts, explicit reset/seed mechanism. Deliver one coherent Linux Networking / socket inspection vertical slice, including concepts, command flags, examples, exercises and sources.
2. Learn and Reference: curriculum navigation, lessons, contextual command anatomy, progressive examples, cross-links and mobile layouts. Approve versioned responsive UI prototypes before implementing new screens.
3. Practice and Review: shared interaction handling, new exercise types, grading, due queue, attempt history and robust feedback; preserve existing `:done` behavior. Verify no answer leakage before unaided submission.
4. Recommendations and visibility: unrestricted navigation, lesson recommendation, evidence-based weak points and configurable sessions. Expand reviewed content incrementally across Linux, networking, PostgreSQL, Kubernetes, Docker, FortiGate, Git and Go.

Acceptance: a learner can open an unstudied or advanced lesson freely; understand a command's flags and arguments before typing; study progressively different examples; practice both command and concept knowledge; submit equivalent authored answers; complete a realistic simulated diagnosis; see explanations after mistakes; return to a scheduled unaided review; observe accurate progress after a reload. Validate import errors and repeat import behavior, schema reset safety, mobile keyboard handling, duplicate progress requests, failed persistence, and all exercise paths. Require repository's TDD and `make check` gate, typecheck, production build, and representative desktop/mobile end-to-end checks. Do not mark release complete until verification is recorded.

## 11. Approval and remaining implementation choices

Owner approval of this document is required before writing the implementation plan. Proposed defaults in this document (session allocation, grading thresholds, first vertical slice, schema field names and assessment representation) are design recommendations, not previously confirmed owner decisions. Exact database table layout, routes, component organization and visual implementation belong to the plan and prototype stages. No production data reset or feature implementation is authorized by committing this proposed document alone.
