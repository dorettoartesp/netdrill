# Linux Starter Lessons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add two foundation lessons, Linux → Processes and Linux Networking → Addresses and Routes, to the bundled v2 pack and seed them into production for a mobile test.

**Architecture:** Content-only change to `content/v2/linux-networking.json`, validated by the existing schema (`parseLearningPack`), reference checker (`validateReferences`) and editorial audit (`auditLearningPack`). Pack tests in `tests/learning-pilot.test.ts` pin the new structure. Production gets it through `npm run db:seed-learning`, which merges by stable ID and preserves progress.

**Tech Stack:** JSON pack `netdrill.pack/v2`, Zod schema in `src/lib/learning/content.ts`, Vitest, Turso/libSQL.

**Spec:** `docs/superpowers/specs/2026-11-29-linux-starter-lessons-design.md`

## Global Constraints

- Do not change any existing entity ID, exercise ID, step ID or position of the Socket Inspection pilot.
- All new IDs are prefixed `linux.`; the topic stays `linux`.
- All copy is English, formal technical register; authored output uses `{"type": "simulated"}`.
- Every flag, default and output column is checked against the official manual: procps-ng `ps(1)`, `pgrep(1)`; `kill(1)` (util-linux); iproute2 `ip-address(8)`, `ip-route(8)`. Add each as a `sources` entry with a versioned URL.
- Every example command is run once in a disposable Linux container (`docker run --rm --network none debian:stable` with `procps` and `iproute2` installed); record the versions in `docs/runbooks/content-authoring-v2.md`.
- `make check` passes before every commit.

## Review Focus

- Mobile typing of commands with spaces, dashes and slashes (e.g. `ip -4 addr show dev lo`, `kill -TERM 4242`): accepted answers include sensible `alternatives` and use `trim` normalization. Test: every typed exercise's canonical answer parses as the command it names.
- `ip route` output for a default route vs. a link-scope route: the interpretation exercise must have exactly one defensible answer. Test: choice exercises have one `correctOptionId` and at least three options.
- `kill` without a signal sends SIGTERM, not SIGKILL. The concept exercise asserts the default. Covered by manual verification; the test pins the choice exercise's correct option ID.
- Reseeding production with the larger pack must not reset Socket Inspection progress. Test: the existing "seeds the pilot twice" test still passes with the new pack.
- The new lessons appear as recommendations without prerequisites blocking them. Test: new lessons have `prerequisiteIds: []` and difficulty `foundation`.

---

### Task 1: Processes lesson

**Files:**
- Modify: `content/v2/linux-networking.json`
- Test: `tests/learning-pilot.test.ts`

**Interfaces:**
- Produces: module `linux.processes` (position 1); lesson `linux.process-inspection`; competencies `linux.list-processes`, `linux.find-process-by-name`, `linux.signal-process`; commands `linux.ps`, `linux.pgrep`, `linux.kill`; sources `linux.source.ps`, `linux.source.pgrep`, `linux.source.kill`.

- [ ] **Step 1: Write the failing test** `it('adds the process inspection lesson with three assessed competencies')`: the pack has module `linux.processes` containing lesson `linux.process-inspection`; that lesson has `difficulty: 'foundation'`, `prerequisiteIds: []`, exactly the three competency IDs above, and 6–8 exercises; every one of those competencies is assessed by at least one non-`guided-typing` exercise; the exercise types include `guided-typing`, `command-recall`, `flag-recall` and `concept-recall` (choice). Update the first test's counts to `modules` length 2, `lessons` length 2 (Task 2 raises them to 3/3).
- [ ] **Step 2: Run it to verify it fails.** Run: `npx vitest run tests/learning-pilot.test.ts`. Expected: FAIL on the missing module.
- [ ] **Step 3: Author the content.** Commands with 3–4 examples each: `ps -ef`, `ps -o pid,ppid,stat,cmd -p <pid>`, `pgrep -a <name>`, `pgrep -u <user> <name>`, `kill <pid>`, `kill -TERM <pid>`, `kill -l`. Concepts `linux.process` and `linux.signal` (SIGTERM default vs. SIGKILL). One `concept-recall` choice exercise: "Which signal does `kill 4242` send?", correct = SIGTERM.
- [ ] **Step 4: Verify the examples** in the disposable container and record the procps-ng and util-linux versions.
- [ ] **Step 5: Run the tests to verify they pass.** Run: `npx vitest run tests/learning-pilot.test.ts`. Expected: PASS, with `validateReferences` and `auditLearningPack` returning `[]`.
- [ ] **Step 6: Commit.** `git commit -m "feat(content): add Linux process inspection lesson"`

### Task 2: Addresses and Routes lesson

**Files:**
- Modify: `content/v2/linux-networking.json`
- Test: `tests/learning-pilot.test.ts`

**Interfaces:**
- Consumes: module `linux.networking` (existing; append the new lesson to `lessonIds`).
- Produces: lesson `linux.addresses-routes`; competencies `linux.read-addresses`, `linux.read-routes`, `linux.diagnose-no-route`; commands `linux.ip-address`, `linux.ip-route`; sources `linux.source.ip-address`, `linux.source.ip-route`.

- [ ] **Step 1: Write the failing test** `it('adds the addresses and routes lesson covering the remaining exercise types')`: lesson `linux.addresses-routes` is in module `linux.networking` after `linux.socket-inspection`, `foundation`, no prerequisites, exactly the three competency IDs above, 6–8 exercises; its exercise types include `fill-argument`, `command-correction`, `output-interpretation` (choice, ≥3 options) and `troubleshooting` (≥2 steps). Set the counts in the first test to 2 modules and 3 lessons.
- [ ] **Step 2: Run it to verify it fails.** Expected: FAIL on the missing lesson.
- [ ] **Step 3: Author the content.** Examples: `ip addr show`, `ip -4 addr show dev <if>`, `ip -br addr`, `ip route show`, `ip route get <addr>`, `ip -4 route show default`. Concepts `linux.cidr-prefix` and `linux.default-route`. Troubleshooting scenario: a host reaches its LAN but not an external address; step 1 reads `ip route` output with no `default` line, step 2 identifies the missing default gateway.
- [ ] **Step 4: Verify the examples** in the container with `iproute2` (loopback-only network; mark routes beyond loopback as simulated) and record the iproute2 version.
- [ ] **Step 5: Run `make check`.** Expected: exit 0, including the unchanged "seeds the pilot twice" test.
- [ ] **Step 6: Commit.** `git commit -m "feat(content): add Linux addresses and routes lesson"`

### Task 3: Publish to production

**Files:**
- Modify: `docs/runbooks/content-authoring-v2.md` (verification record for the new lessons)

- [x] **Step 1: Preview against production.** Run `parseLearningPack`, `validateReferences` and `auditLearningPack` on the pack (as the tests do). Expected: no issues.
- [x] **Step 2: Seed production.** With the production `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` for `netdrill-prd` (the database the Vercel production deployment reads; the 2026-11-29 seed targeted the unused `netdrill-v2` by mistake and was repeated against `netdrill-prd` on 2026-11-30, 64 entities) loaded from a chmod 600 scratch file, run `npm run db:seed-learning`. Expected: `Learning seed completed. Packs: 1.`, with more submitted entities than the previous 28. Delete the scratch file afterwards.
- [ ] **Step 3: Smoke check.** `curl` the production `/learn` (expect 307 to `/login` without a session). Ask the owner to sign in on their phone and open both new lessons.
- [ ] **Step 4: Commit the runbook update, push the branch and merge to `main`** (fast-forward).
