# NetDrill 2.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a structured technical microlearning application with curriculum, rich command instruction, active recall, simulated troubleshooting, spaced review and reference navigation.

**Architecture:** Retain the Next.js application and libSQL database. Build the new learning domain under src/lib/learning with a versioned content contract, separate public and private exercise projections, deterministic assessment and recommendation services. Develop on an isolated branch, validate a complete vertical slice before switching production, and keep real execution out of scope.

**Tech Stack:** Existing Next.js 14 App Router, React 18, TypeScript, Zod 4, libSQL/Turso, Tailwind CSS, Vitest, Vercel; no paid inference or external lab services.

**Spec:** docs/superpowers/specs/2026-11-28-netdrill-v2-learning-design.md (approved in conversation on 2026-11-28).

## Global Constraints

- Read AGENTS.md, the approved spec, current architecture decisions, and applicable repository skills before work. All code, comments, UI, documentation, tests and commits in English.
- Use TDD: observe failing tests before production changes. Every task ends with `make check` exit 0; no commit otherwise. Preserve or exceed 90% src/lib coverage; also run typecheck and production build before release.
- No new production UI screen before explicit approval of its responsive, versioned prototype. Existing keyboard and mobile behavior must remain usable.
- Curriculum prerequisites and recommendations are advisory. No lesson access gate.
- No arbitrary shell execution. Outputs explicitly marked simulated. No paid inference.
- Destructive rebuild of v1 content and history is permitted by owner but never an implicit migration or startup action. Target-specific confirmation is mandatory. Do not reset production in this plan without an explicit cutover operation.
- Reuse framework, styles and components; new dependencies require justification. Stable IDs; no duplicate content or fabricated technical claims. No hardcoded host paths or secrets.
- No production cutover until pilot, acceptance tests and owner-approved screens are complete.

## Review Focus

1. Old or wrong database selected: normal startup cannot erase anything; test Task 3.
2. Invalid or dangling references across packs: dry run and import reject atomically; test Task 4.
3. Blind test answer leakage, including server payload and educational navigation: test Tasks 7 and 8.
4. Duplicate requests, stale attempts, hidden hints, network errors: one recorded review, accurate grading, no premature advancement; test Task 8.
5. No due items, all items due, or no assessed competencies: no fabricated mastery and no silently scheduled future items; test Task 9.

## File and delivery map

Keep v1 code operational on the current main while developing v2 on an isolated branch. During implementation add v2 tables prefixed learning_ and routes under /learn, /practice, /review and /reference; these are temporary coexistence boundaries, not a promise of backward compatibility. Retire the old application paths only in Task 11. A fresh v2 database is acceptable. Do not modify the current destructive migration to simply drop legacy data on a version bump.

- src/lib/learning/content.ts, references.ts, editorial.ts, import.ts, catalog.ts: v2 schema, validation, import and query projections.
- src/lib/learning/storage.ts, reset.ts; scripts/reset-learning.ts, seed-learning.ts: additive initialization and explicit reset.
- src/lib/learning/assessment.ts, grading.ts, attempts.ts, recommendations.ts, session.ts, progress.ts: typed assessment, attempts, reviews and competency evidence.
- src/app/api/learning/import/route.ts, exercises/[id]/route.ts, attempts/route.ts, lesson-progress/route.ts: authenticated v2 endpoints.
- src/app/learn, practice, review, reference: server/client learning experiences.
- src/components/learning: focused view components; reuse TerminalPrompt and mobile keyboard behavior where compatible.
- content/v2/linux-networking.json, docs/api/learning-pack.schema.json, docs/api/learning-contract.md: pilot and contracts.
- tests/learning-*.test.ts(x): deterministic unit and in-memory libSQL integration tests, SSR markup tests; add browser acceptance script/checklist under tests/e2e and docs/runbooks.

### Slice A — Content foundation and pilot

### Task 1: Versioned instructional contract

**Files:** Create src/lib/learning/content.ts, tests/learning-content.test.ts, tests/fixtures/learning.ts; modify scripts/content-schema.ts and docs/api/learning-pack.schema.json (new output, keep v1 output until cutover).

**Interfaces:** export learningPackSchema, type LearningPack = z.infer<typeof learningPackSchema>, type EntityKind, Exercise, Lesson, Command, LearningSection, ContentIssue; parseLearningPack(raw: unknown): {ok:true;pack:LearningPack}|{ok:false;issues:ContentIssue[]}; learningPackJsonSchema(): Record<string,unknown>. ContentIssue has path, message, code.

- [x] Write failing tests:
  - valid pilot-shaped pack parses with format "netdrill.pack/v2"; missing command default behavior, exercise explanation or flag purpose fails at its field path.
  - reject unknown exercise discriminator, duplicate IDs within pack, missing required command/flag/argument fields and malformed source URL; permit a command without flags.
  - canonical and alternative typed responses retained verbatim; empty accepted-answer arrays rejected; reject non-simulated execution modes at initial release.
- [x] Run `npx vitest run tests/learning-content.test.ts`; expect missing module or failing requirements.
- [x] Define strict Zod objects for Topic, Module, Lesson, Competency, Concept, Command, Procedure, Exercise and Source per spec §5. Top-level arrays default empty; reject empty packs. Stable IDs globally topic-prefixed; flag and example IDs scoped to parent command. Model typed answers as {canonical:string; alternatives:string[]; normalization:"exact"|"trim"|"case-insensitive-trim"}; only allow case-insensitive normalization for non-command answer types. Guided typing, command-recall, flag-recall, fill-argument, concept-recall, output-interpretation, command-correction and troubleshooting are discriminated types. Support structured-choice or self-assessed rubric only for concept/output/scenario interpretation. Troubleshooting uses ordered step IDs and authored outcomes; bounded transitions reference next step IDs or terminal outcome. Separate learning sections into text/concept/worked-example/procedure/practice references. Source IDs reference title, URL, version/platform and optional verification date.
- [x] Generate JSON Schema from Zod; export stable inferred types; test schema generation and documented example.
- [x] Run focused tests, `make check`; commit `feat(content): define NetDrill v2 learning pack contract`.

Verification: 28 focused tests passed after confirming RED, including three regressions found during independent review. `make check` passed with 208 tests in 30 files. Type checking passed and `src/lib` coverage was 98.94% lines and 90.63% branches. Independent review approved the final change.

### Task 2: Semantic and editorial validation

**Files:** Create src/lib/learning/references.ts, editorial.ts, tests/learning-references.test.ts, tests/learning-editorial.test.ts.

**Interfaces:** validateReferences(pack: LearningPack, existing: ReadonlyMap<string, {id:string;kind:EntityKind;topic:string;body:unknown}>): ContentIssue[]; auditLearningPack(pack: LearningPack): ContentIssue[] (warnings). Export collectEntities(pack): {id:string;kind:EntityKind;topic:string;body:unknown}[].

- [x] Tests: unknown/mismatched lesson exercise, command option, source, competency, module and procedure references rejected; cross-topic valid reference accepted; prerequisites A→B→A rejected; troubleshooting nonexistent next step and unreachable/cyclic paths rejected; duplicate local flag IDs rejected. Editorial checks report missing sources, undocumented example token, short descriptions/insufficient progressive examples (heuristics, not truth claims); a simple command with justified fewer examples can pass with no count warning.
- [x] Run `npx vitest run tests/learning-references.test.ts tests/learning-editorial.test.ts`; expect failures.
- [x] Implement graph and type checks against merged catalog (including existing prerequisite edges where needed), path-specific issues, distinct nonblocking editorial warnings. Use the existing catalog entity records for cycle validation across packs. Never infer option meaning from letters; authored example bindings reference option IDs. Use source verification as a manual checklist, not an automatic factual score.
- [x] Run focused tests and `make check`; commit `feat(content): validate learning references and editorial quality`.

Verification: 18 focused tests passed after RED. Independent re-review approved the merged catalog checks and editorial warnings. The full gate passed with 226 tests in 32 files. Type checking passed and `src/lib` coverage was 98.99% lines and 91.80% branches.

### Task 3: Safe database initialization and explicit reset

**Files:** Create src/lib/learning/storage.ts, reset.ts, scripts/reset-learning.ts, tests/learning-storage.test.ts; modify package.json, docs/runbooks/learning-reset.md (new), src/lib/migrate.ts to guard startup from destructive upgrade.

**Interfaces:** initializeLearningStorage(db: Client): Promise<void>; resetLearningStorage(db: Client, authorization:{expectedTarget:string;actualTarget:string;confirmation:string;allowProduction:boolean;environment:string}): Promise<void>. CLI `npm run db:reset-learning -- --target <nonsecret identifier> --confirm RESET-NETDRILL-V2`; production requires additional --allow-production.

- [x] Tests: initialization on populated v1 DB leaves old tables and progress intact; unknown version never drops existing tables; repeated v2 init preserves rows; reset refuses missing/wrong token, target mismatch and production without explicit flag; confirmed reset removes only owned learning tables, preserves unrelated sentinel tables.
- [x] Run `npx vitest run tests/learning-storage.test.ts tests/db.test.ts`; expect new tests fail.
- [x] Create learning_entities (id, kind, topic, body, timestamps), learning_links (from_id,to_id,relation), learning_attempts (attempt_id, exercise_id, mode, state/evidence, timestamps), learning_review_events (review_id PK, attempt_id UNIQUE, exercise_id, outcome), learning_review_state (exercise_id PK, SM-2 state, due_at), learning_lesson_progress (lesson_id PK, status, updated_at), learning_schema_meta. Use foreign-key constraints where supported and explicit transactional deletion. Reset only allowlisted tables; no secrets in target identity/logs. Normal runMigrations must refuse an unexpected legacy version rather than drop existing data; update old tests for explicitly authorized initialization/reset. CLI validates actual configured DB identity; do not call reset from HTTP routes.
- [x] Focused tests, `make check`; commit `feat(storage): add guarded learning schema initialization and reset`.

Verification: 26 focused tests passed after RED. Independent review also verified initialization and guarded reset over HTTP against two isolated libSQL server databases. `make check` passed with 249 tests in 33 files. Type checking passed and `src/lib` coverage was 98.70% lines and 91.54% branches. Hosted Turso was not exercised.

### Task 4: Import, export and catalog

**Files:** Create src/lib/learning/import.ts, catalog.ts, src/app/api/learning/import/route.ts, tests/learning-import.test.ts, tests/learning-import-api.test.ts, docs/api/learning-contract.md.

**Interfaces:** importLearningPack(db:Client, raw:unknown, opts:{dryRun:boolean}):Promise<LearningImportResult>; exportLearningPack(db:Client,topic:string):Promise<LearningPack>; getLearningEntity(db,id):Promise<LearningEntity|null>; listLearningEntities(db,filter:{topic?:string;kind?:EntityKind}):Promise<LearningEntity[]>; searchReference(db,query:string):Promise<LearningEntity[]>.

- [x] Tests: dry run writes nothing; full import commits all records; repeated import same IDs creates zero duplicates and preserves review history; invalid reference or failure mid-transaction changes nothing; absent records remain; conflicting kind rejected; export→import round trip reproduces IDs and semantic content; changing exercise assessment semantics under same ID rejected after attempts exist; new ID accepted; empty/non-JSON/over-2-MiB/unauthenticated API requests rejected.
- [x] Run `npx vitest run tests/learning-import.test.ts tests/learning-import-api.test.ts`; expect failures.
- [x] Use existing authenticated route/middleware patterns, bounded 2 MiB body, validation, atomic writes and deterministic export. Merge catalog graph before validating; verify inside write transaction. API POST returns structured summary, issues and warnings; GET with topic exports. Exclude attempts and review state from content exports. Provide stable ordering for lesson sequence. Keep authoring/admin API separate from student attempt responses.
- [x] Run focused tests and `make check`; commit `feat(content): import export and query learning packs`.

Verification: 26 focused tests passed after RED. Independent review approved transactional import, catalog, export and the authoring API. `make check` passed with 275 tests in 35 files. Type checking passed and `src/lib` coverage was 98.90% lines and 92.82% branches.

### Task 5: Pilot content and authoring process

**Files:** Create content/v2/linux-networking.json, src/lib/learning/authoring.ts, scripts/seed-learning.ts, tests/learning-pilot.test.ts, docs/runbooks/content-authoring-v2.md; modify package.json and prompts/gerador-conteudo.md.

**Interfaces:** buildLearningAuthoringPrompt():string; seedLearningContent(db:Client,dir:string):Promise<{packs:number;entities:number}>.

- [x] Tests: pilot validates against structural and semantic rules; all competencies have at least one unaided assessment; all exercise types have a representative item; all example token bindings resolve; seed twice preserves progress and counts; embedded authoring prompt example validates.
- [x] Run `npx vitest run tests/learning-pilot.test.ts`; expect failures.
- [x] Write one coherent module: sockets/TCP/UDP/bind addresses/states; ss and lsof basics, flags, argument formats, default behavior and safety; progressively combine options then interpret results and diagnose loopback-only service. Aim 8–15 meaningful examples per rich command, at least three use cases/pitfalls where applicable. Include official iproute2 ss and lsof documentation references and version scope; label generated output as simulated. Include short and multiline exercises, concept recall, flag recall, corrections, interpretations and scenario steps. Use stable IDs; provide authoring prompt with schema, example, technical verification checklist.
- [x] Run focused tests, `make check`; commit `feat(content): add verified socket inspection pilot`. This is the exemplar, not a bulk content-generation task.

- [x] Repeat command verification in a separately provisioned disposable Linux environment during release acceptance. All 16 examples passed in a network-disabled Debian 13 container.

Verification: 9 focused tests passed after RED. Independent review checked all 16 main example forms with disposable loopback fixtures on the Linux host at the cited tool versions. The host did not allow creation of a network namespace. Two CLI seeds against a disposable database reported one pack and 28 entities each. `make check` passed with 284 tests. Type checking passed and `src/lib` coverage was 99.02% lines and 93.66% branches.

### Slice B — Learn and Reference

### Task 6: Responsive prototypes and curriculum navigation

**Files:** Create prototypes/learning-dashboard, learning-lesson, learning-reference (index.html and README.md in each); after approval create src/app/learn/page.tsx, src/app/learn/[id]/page.tsx, src/app/reference/page.tsx, src/app/reference/[id]/page.tsx, src/components/learning/CurriculumView.tsx, LessonView.tsx, CommandAnatomy.tsx, ReferenceView.tsx; tests/learning-views.test.tsx.

**Interfaces:** CurriculumView({modules,lessons,recommendation}); LessonView({lesson,sections,exerciseLinks}); CommandAnatomy({command,exampleId?}); ReferenceView({query,results}); use public catalog entity types, not raw assessment answers.

- [x] Create and version responsive desktop/tablet/mobile visual prototypes with light/dark states, navigation, command anatomy, flags and arguments, progressively ordered examples, reference search and accessible focus. Browser verification covered 390, 768, and 1440 px and both themes. Independent review approved the prototypes for presentation.
- [x] Obtain explicit owner approval before writing production screen code. Record approval in each prototype README.
- [x] Tests: advanced lesson accessible despite unmet prerequisites; flags render long/short forms, effects, defaults, argument units and examples; sample output labeled simulated; missing/empty optional collections do not produce broken views; lesson lists in authored order; no answer material on direct practice link; reference search result opens relevant entity; no untranslated or emoji microcopy.
- [x] Run `npx vitest run tests/learning-views.test.tsx`; expect failures.
- [x] Implement routes and components using existing UI primitives and SSR catalog queries. Context, explanation, worked examples and practice links in Learn; searchable full reference independent of curriculum. Include keyboard navigation and mobile breakpoints. Add persistent lesson progress via POST lesson-progress with validated lesson ID and status (opened/completed), not mastery credit; test reload and unknown ID.
- [x] Focused tests, browser checks at 390/768/1440 px and `make check`; commit `feat(learn): add curriculum lessons and technical reference`.

Verification: 9 focused tests passed after RED. Independent review approved. Chromium at 390, 768 and 1440 px verified both themes and completion after reload. Type checking passed. `make check` passed 293 tests.

### Slice C — Practice and Review

### Task 7: Assessment engine and public/private projections

**Files:** Create src/lib/learning/assessment.ts, grading.ts, tests/learning-assessment.test.ts, tests/learning-grading.test.ts.

**Interfaces:** assessExercise(exercise:Exercise,response:ExerciseResponse):AssessmentResult; toPublicExercise(exercise:Exercise,mode:StudyMode):PublicExercise; gradeRecall(evidence:RecallEvidence):0|1|2|3|4|5. StudyMode = "guided"|"practice"|"review"; result = correct/incorrect/self-assess/scenario-continuation with safe feedback; evidence tracks unaided errors, hints, reveal, explicit no recall and completion.

- [x] Tests: first unaided correct grade 5; one minor error then correct grade 4; two or more errors then correct grade 3; hint/reveal caps at 2; repeated failures grade 1; explicit no recall grade 0; guided outcomes never produce a review grade. Authored command alternatives accepted; unlisted flag reorder, case change or quoting changes rejected. Scenario transition uses authored observations only; open rubric never falsely auto-passes. Public recall projection JSON has no canonical/alternatives, revealing hints, expected output or answer-bearing learning body.
- [x] Run `npx vitest run tests/learning-assessment.test.ts tests/learning-grading.test.ts`; expect failures.
- [x] Implement deterministic type-specific assessment, no shell evaluation. For grade 4 define minor error as one unsuccessful attempt followed by unaided correction; do not expose expected line during recall. Allow post-submission explanations according to mode; self-assessment is explicit and distinguishable from automatic assessment.
- [x] Focused tests and `make check`; commit `feat(assessment): implement typed recall and safe grading`.

Verification: 27 focused tests passed after RED, independent review approved, and `make check` passed 320 tests. Type checking passed.

### Task 8: Durable attempts and interactive practice

**Files:** Create src/lib/learning/attempts.ts, src/app/api/learning/exercises/[id]/route.ts, src/app/api/learning/attempts/route.ts, src/app/practice/page.tsx, src/components/learning/PracticeSession.tsx, tests/learning-attempts.test.ts, tests/learning-attempt-api.test.ts, tests/learning-practice.test.tsx; create prototypes/learning-practice before UI work.

**Interfaces:** startAttempt(db,{exerciseId,mode,now}):Promise<AttemptSnapshot>; applyAttemptAction(db,{attemptId,actionId,expectedVersion,action,now}):Promise<AttemptSnapshot>; action discriminator submit/reveal/hint/self-assess/finish-no-recall; server derives grades; no client grade accepted. Snapshot includes public exercise, version, safe feedback and completed state.

- [x] Prototype and obtain approval for guided typing, blind recall, structured response, scenario, error/retry, mobile keyboard, and finish states before production UI.
- [x] Tests: starting recall never serializes answers; duplicate action ID returns same result; stale version returns conflict without modifying state; duplicate completion creates one review event; guessed grade ignored/rejected; invalid/unknown exercise rejected; review failure and retry maintain state; voluntary practice does not alter due date; reveal during recall is persisted and limits grade; attempt reload restores progress; all submission paths recognize :done including first attempt, multiline Enter/Ctrl+Enter, desktop/mobile Validate. Normal multiline Enter inserts newline.
- [x] Run `npx vitest run tests/learning-attempts.test.ts tests/learning-attempt-api.test.ts tests/learning-practice.test.tsx`; expect failures.
- [x] Transactionally store attempts and review events; use compare-and-set version and unique IDs for idempotency; server computes SM-2 using calculateSM2. Define repeated failure completion and assisted outcomes as early review next day; never schedule a guided attempt. For a newly learned item, start first review state only after a scored recall outcome. Return safe public snapshots; never trust client hints or grade. UI reuses existing terminal, :done dispatcher and mobile controls; no optimistic advancement on failed persistence. On leaving recall to see material, record reveal before exposing it via the attempt flow; general reference remains freely available and manual self-assessment cannot be represented as unaided verified performance.
- [x] Verify browser keyboard/mobile scenarios, focused tests and `make check`; commit `feat(practice): add durable interactive learning attempts`.

Verification: 12 focused tests after RED, independent review, typecheck and 332 full gate tests passed. Chromium covered 390/768/1440 px and keyboard, mobile, scenario and reload flows.

### Task 9: Review queues and competency evidence

**Files:** Create src/lib/learning/session.ts, progress.ts, recommendations.ts, src/app/review/page.tsx, src/components/learning/ReviewSettings.tsx, CompetencySummary.tsx, tests/learning-session.test.ts, tests/learning-progress.test.ts, tests/learning-recommendations.test.ts; create prototypes/learning-review.

**Interfaces:** buildLearningSession(db,{topics,minutes,allocation,now}):Promise<SessionPlan>; allocation {review:number;practice:number;learn:number}; getCompetencyEvidence(db,competencyId):Promise<CompetencyEvidence>; recommendLesson(db,{topics,now}):Promise<LessonRecommendation|null>.

- [x] Prototype and approve review settings and progress. Tests: 30-minute preset produces 15/9/6 approximate minutes; allocation must total 100; zero due items reallocates to eligible work, never future scheduled reviews; due-only queue sorted oldest overdue then stable ID; multi-topic interleaving; new lessons in authored order; timed/untimed support; missing prerequisites shown advisory; no evidence → unknown; guided answers not counted as unaided mastery; attempt counts reflect actual evidence; free practice never reschedules.
- [x] Run `npx vitest run tests/learning-session.test.ts tests/learning-progress.test.ts tests/learning-recommendations.test.ts`; expect failures.
- [x] Implement due/weakness/new learning buckets and transparent deterministic recommendations. Estimate exercise/lesson time from authored estimates or documented defaults; session budgets approximate and refill eligible buckets. Evidence includes attempts, recent accuracy, last successful recall and due status by competency dimension; mark insufficient evidence unknown rather than fabricate a score. UI provides 15/30/45/60/untimed, filters and default allocation 50/30/20. Recommendation reason and prerequisites link to accessible lessons.
- [x] Focused tests, browser review workflow and `make check`; commit `feat(review): add scheduled review and competency recommendations`.

Verification: 7 focused tests passed after RED, TypeScript passed, and make check passed 339 tests. Independent review covered queue safety and evidence. Chromium passed at 390/768/1440 px.

### Slice D — Integration, rollout and content expansion

### Task 10: Integrated navigation and content authoring UX

**Files:** Create prototypes/learning-import and learning-home; modify src/components/ImportScreen.tsx, src/app/import/page.tsx, src/app/page.tsx, src/app/layout.tsx and navigation as needed after approvals; tests/learning-import-view.test.tsx, tests/learning-navigation.test.tsx.

**Interfaces:** ImportScreen uses v2 JSON schema, authoring prompt and /api/learning/import dry run; navigation Learn/Practice/Review/Reference; preserve authenticated access.

- [x] Prototype and obtain owner approval for home/navigation/import. Tests: dashboard recommends next lesson but links freely to any lesson; import preview presents warnings/errors and counts; invalid pack cannot confirm; successful reimport leaves progress intact; failed save retains upload; empty catalog shows import and seed guidance; keyboard shortcuts do not intercept text typing.
- [x] Run focused tests and observe failures.
- [x] Wire new dashboard, import preview/export and navigation. Keep old routes behind documented transitional behavior during local/hml validation; no production cutover yet. Preserve PIN auth and existing portability/security controls. Complete and update architecture, development, API, backlog and ADR documentation for substantive decisions.
- [x] Run focused tests and `make check`; commit `feat(app): integrate NetDrill v2 navigation and authoring`.

Verification: 12 focused tests passed after RED, 351 tests passed in make check, and TypeScript and independent review passed. Chromium verified navigation/authentication, import preview and retry, and export downloads.

### Task 11: Release acceptance and controlled cutover

**Files:** Create docs/runbooks/netdrill-v2-release.md, tests/e2e/learning-acceptance.md (and automated browser tests using existing tooling or an explicitly approved dev-only dependency); update README.md, docs/ARCHITECTURE.md, docs/DEVELOPMENT.md, docs/api/README.md, docs/SECURITY_PRACTICES.md, .agents/memory/decisions.md, CHANGELOG.md, VERSION, relevant ADRs, scripts/deploy.sh, package.json and legacy routes/tests as required.

**Interfaces:** Document clean local seed, HML deployment, explicit reset command, rollback/restore target and production smoke test. No automated deletion on normal deploy.

- [ ] Validate pilot in clean local and HML DB. Tests/acceptance: free advanced navigation; concept→flags→examples→guided typing→blind recall; mobile/desktop :done; alternate answer; output interpretation; multi-step simulated diagnosis; due scheduling and reload; failed save and retry; duplicate review; import dry run/reimport; target-specific reset guard. Include light/dark and accessibility checks, auth on all new APIs, no leaked answers in recall network responses.
- [ ] Run `npm test`, `npx tsc --noEmit`, `npm run build`, `make check`; all must exit 0. Record real commands/results and browser evidence. Review full branch and fix failures before release.
- [ ] Demonstrate the pilot to the owner and obtain acceptance before widening content. Retire v1 routes and content artifacts only when v2 replacement is available; update tests and references. Keep legacy data untouched unless an explicit reset is chosen. Prefer provisioning a clean Turso DB and switching environment config for production rollback; if resetting an existing DB, use documented explicit target confirmation. Do not reset production merely by executing this plan.
- [ ] Re-run all gates after final integration; commit `feat: release NetDrill v2 microlearning pilot`. PR/review/merge according to repository governance; deploy only with owner-approved production target.

Local acceptance evidence: 356 tests, typecheck, production build and make check passed. Chromium accepted the pilot on a clean SQLite file and a separate disposable loopback libSQL server. See [acceptance evidence](../../../tests/e2e/learning-acceptance.md). Hosted HML, owner acceptance, dependency remediation and production target approval remain pending.

### Task 12: Expand content after pilot acceptance

**Files:** New content/v2 packs and content quality tests, docs/backlog/roadmap.md.

- [ ] Prioritize Linux and networking fundamentals; then PostgreSQL, Kubernetes, Docker, FortiGate, Git and Go. Each pack delivered independently with source verification, progression, competency coverage and example output checks. Use pilot's authoring standard. Never generate hundreds of near-duplicate questions solely to meet a quota.
- [ ] For each pack: add failing coverage/validation tests where relevant, generate reviewed pack, validate structural/semantic/editorial results, import dry run and test reimport, `make check`, then commit with topic-specific Conventional Commit.
- [ ] Real sandbox execution is explicitly outside this plan; open a separate design when needed.

## Spec coverage and execution handoff

Spec §§1–5 map to Tasks 1–6 and 10; §6 to Tasks 7–8; §7 to Task 9; §8 to Tasks 3–4 and 11; §9 to the simulated-only boundary and optional execution mode; §10 to Tasks 5–12. New feature code and actual UI prototypes are not part of this planning commit.

Implement slice by slice on an isolated worktree. Recommended execution is subagent-driven if the execution harness supports isolated agents; otherwise execute natively with independent whole-branch review. The owner must review this plan and select execution before code changes. The first milestone is the pilot, not wholesale content migration.
