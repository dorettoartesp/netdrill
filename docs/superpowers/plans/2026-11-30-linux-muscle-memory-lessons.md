# Linux muscle-memory lessons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add six Linux and Linux networking lessons (about 45 exercises, typed-answer heavy) to the existing pack and seed them into production `netdrill-prd`.

**Architecture:** Content-only change. Each lesson appends entities (competencies, concepts, sources, commands, exercises, lesson, module link) to `content/v2/linux-networking.json`; `tests/learning-pilot.test.ts` gets one failing test per lesson first. No application code changes.

**Tech Stack:** `netdrill.pack/v2` JSON, Vitest, `parseLearningPack` / `validateReferences` / `auditLearningPack`, Docker (`debian:stable`) for verification, Turso CLI for the seed.

**Spec:** `docs/superpowers/specs/2026-11-30-linux-muscle-memory-lessons-design.md`

## Global Constraints

- Every existing entity and exercise ID stays unchanged; new IDs are `linux.`-prefixed.
- About 7–8 exercises per lesson; at least 75% of each lesson's exercises are typed (`guided-typing`, `command-recall`, `flag-recall`, `fill-argument`, `command-correction`).
- Every typed answer uses `normalization: "trim"` and lists the common equivalent forms (long/short flags, flag order, combined flags, subcommand abbreviations) as `alternatives`.
- Lesson 6: exactly one tool fits each scenario; all accepted forms start with that tool's command name; prompts never name the tool.
- Every networking command has a "when to use" concept naming the symptom and the layer it tests; `dig` vs `nslookup` vs `resolvectl` and `traceroute` vs `tracepath` are distinguished.
- All exercises `executionMode: "simulated"`; observations and example outputs are labeled simulated.
- Addresses and names in content use only loopback, RFC 1918, RFC 5737 (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`) and RFC 2606 names (`example.com`, `example.net`, `.test`).
- Each command: ≥ 3 distinct examples (set `exampleCountRationale` when < 8), first `foundation`, last `advanced`, ≥ 3 use cases, ≥ 3 pitfalls, every token binding resolves.
- Sources name the upstream manual and the exact version found in `debian:stable`; netcat is OpenBSD netcat (`netcat-openbsd`).
- English, formal technical register. Conventional Commits. `make check` exit 0 before each commit.

## Review Focus

- A learner types a correct equivalent form (long flag, different flag order) and it is rejected → each lesson test asserts a list of accepted forms (Tasks 1–6).
- A lesson 6 scenario names the tool or accepts another tool → Task 6 asserts no prompt contains its canonical command name and every alternative starts with it.
- Content contains a real public address or domain → Task 1 adds a pack-wide test for documentation-only addresses; every later task keeps it green.
- A typed share below 75% slips in because choice items are faster to write → shared helper asserts it per lesson (Task 1).
- OpenBSD vs traditional netcat flag differences (`-z`, `-q`) mislead learners → Task 5 adds a pitfall on `nc` naming the variant and the verification runs `netcat-openbsd`.

---

### Task 1: Services and logs lesson (`systemctl`, `journalctl`)

**Files:**
- Modify: `content/v2/linux-networking.json`
- Test: `tests/learning-pilot.test.ts`

**Interfaces:**
- Produces: test helper `expectTypedLesson(id: string, opts: { moduleId: string; position: number; difficulty: 'foundation' | 'intermediate'; prerequisiteIds: string[]; competencyIds: string[]; commandIds: string[] }): { exercises }` that asserts the `readLesson` result matches, 6–8 exercises, typed share ≥ 0.75, every competency assessed by a non-`guided-typing` exercise, every typed answer has `normalization: 'trim'`. Helper `accepted(id): string[]` (lift the local closure from the "equivalent command forms" test to module scope).
- Produces: module `linux.system` (position 2, title "System"); lesson `linux.services-logs` (position 0); competencies `linux.inspect-service`, `linux.control-service`, `linux.read-service-logs`; commands `linux.systemctl`, `linux.journalctl`; concept `linux.systemd-unit`.

- [ ] **Step 1: Write the failing tests.** `it('adds the services and logs lesson')` calls `expectTypedLesson('linux.services-logs', { moduleId: 'linux.system', position: 0, difficulty: 'foundation', prerequisiteIds: [], competencyIds: [the three above], commandIds: ['linux.systemctl', 'linux.journalctl'] })` and asserts accepted forms: `journalctl -u nginx --since "10 min ago"` ↔ `journalctl --unit nginx --since "10 min ago"`; `journalctl -u nginx -f` ↔ `journalctl -fu nginx`; `systemctl status nginx` ↔ `systemctl status nginx.service`. Add `it('uses only documentation addresses and names')`: every IPv4 literal in the serialized pack is in 127/8, 10/8, 172.16/12, 192.168/16 or the three RFC 5737 ranges, and every hostname-looking token ending in `.com|.net|.org` is `example.com|example.net|example.org` or a subdomain of them. Update the first test's counts to 3 modules and 4 lessons.
- [ ] **Step 2: Run** `npx vitest run tests/learning-pilot.test.ts`. Expected: FAIL on missing lesson `linux.services-logs` (the address test may pass already).
- [ ] **Step 3: Author the content.** Examples: `systemctl status nginx`, `systemctl is-active nginx`, `systemctl restart nginx`, `systemctl list-units --failed`, `journalctl -u nginx`, `journalctl -u nginx -f`, `journalctl -u nginx --since "10 min ago"`, `journalctl -p err -b`. Exercise types include `guided-typing`, `command-recall`, `flag-recall`, `fill-argument`, and one `concept-recall` (choice) on "restart vs reload".
- [ ] **Step 4: Verify** in a systemd-enabled `debian:stable` container (`docker run -d --privileged --cgroupns=host -v /sys/fs/cgroup:/sys/fs/cgroup:rw` with `/sbin/init`, a fixture unit). If systemd cannot boot, verify against `systemctl(1)`/`journalctl(1)` of the container's systemd version and record the limitation in the runbook in Task 7. Record the systemd version in the sources.
- [ ] **Step 5: Run** `npx vitest run tests/learning-pilot.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(content): add Linux services and logs lesson` (after `make check` exit 0).

### Task 2: Files and search lesson (`find`, `grep`, `tail`)

**Files:** Modify `content/v2/linux-networking.json`; Test `tests/learning-pilot.test.ts`.

**Interfaces:**
- Consumes: `expectTypedLesson`, `accepted` (Task 1); module `linux.system`.
- Produces: lesson `linux.files-search` (position 1); competencies `linux.find-files`, `linux.search-text`, `linux.follow-file`; commands `linux.find`, `linux.grep`, `linux.tail`.

- [ ] **Step 1: Write the failing test** `it('adds the files and search lesson')` with `expectTypedLesson(..., { moduleId: 'linux.system', position: 1, difficulty: 'foundation', ... })` and accepted forms: `grep -rn timeout /etc/nginx` ↔ `grep -nr timeout /etc/nginx` ↔ `grep -r -n timeout /etc/nginx`; `tail -n 50 /var/log/syslog` ↔ `tail -50 /var/log/syslog` ↔ `tail --lines=50 /var/log/syslog`; `grep -i error app.log` ↔ `grep --ignore-case error app.log`. Counts: 3 modules, 5 lessons.
- [ ] **Step 2: Run** the test file. Expected: FAIL on missing lesson.
- [ ] **Step 3: Author the content.** Examples: `find /var/log -name "*.log"`, `find /var/log -mtime -1`, `find / -size +100M`, `grep -i error app.log`, `grep -rn timeout /etc/nginx`, `grep -v '^#' nginx.conf`, `tail -n 50 /var/log/syslog`, `tail -f /var/log/syslog`. Include one `command-correction` (e.g. `find -name *.log /var/log` → path first, quoted pattern).
- [ ] **Step 4: Verify** in `debian:stable` against a fixture directory tree; record findutils, grep and coreutils versions.
- [ ] **Step 5: Run** the test file. Expected: PASS.
- [ ] **Step 6: Commit** `feat(content): add Linux files and search lesson`.

### Task 3: Disk and memory lesson (`df`, `du`, `free`)

**Files:** Modify `content/v2/linux-networking.json`; Test `tests/learning-pilot.test.ts`.

**Interfaces:**
- Consumes: Task 1 helpers; module `linux.system`.
- Produces: lesson `linux.disk-memory` (position 2); competencies `linux.check-filesystem-space`, `linux.find-large-directories`, `linux.read-memory`; commands `linux.df`, `linux.du`, `linux.free`; concept `linux.available-memory` (why `available`, not `free`, is the number to read).

- [ ] **Step 1: Write the failing test** `it('adds the disk and memory lesson')`, position 2, plus accepted forms: `df -h` ↔ `df --human-readable`; `du -sh /var/*` ↔ `du -hs /var/*` ↔ `du -s -h /var/*`; `free -h` ↔ `free --human`. Asserts one `output-interpretation` choice whose correct option names the `available` column. Counts: 3 modules, 6 lessons.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Author.** Examples: `df -h`, `df -h /var`, `df -i`, `du -sh /var/log`, `du -sh /var/* | sort -h`, `du -h --max-depth=1 /var`, `free -h`, `free -h -s 2`.
- [ ] **Step 4: Verify** in the container; record coreutils and procps-ng versions; output sizes are fixture substitutes, labeled simulated.
- [ ] **Step 5: Run.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(content): add Linux disk and memory lesson`.

### Task 4: DNS resolution lesson (`dig`, `nslookup`, `resolvectl`)

**Files:** Modify `content/v2/linux-networking.json`; Test `tests/learning-pilot.test.ts`.

**Interfaces:**
- Consumes: Task 1 helpers; module `linux.networking` (append to `lessonIds`).
- Produces: lesson `linux.dns-resolution` (networking position 2); competencies `linux.query-dns-record`, `linux.query-specific-resolver`, `linux.inspect-system-resolver`; commands `linux.dig`, `linux.nslookup`, `linux.resolvectl`; concepts `linux.when-dig`, `linux.when-nslookup`, `linux.when-resolvectl`.

- [ ] **Step 1: Write the failing test** `it('adds the DNS resolution lesson')` with `{ moduleId: 'linux.networking', position: 2, difficulty: 'foundation', prerequisiteIds: [] }`; networking `lessonIds` equal `['linux.socket-inspection', 'linux.addresses-routes', 'linux.dns-resolution']`; the three `when-*` concepts exist and each `explanation` is non-empty; accepted forms: `dig +short example.com` ↔ `dig example.com +short`; `dig @192.0.2.53 example.com` ↔ `dig example.com @192.0.2.53`; `dig MX example.com` ↔ `dig example.com MX` ↔ `dig -t MX example.com`. Counts: 3 modules, 7 lessons.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Author.** Concept content to pin: `dig` — full answer, any record type, query a chosen server with `@server`, bypasses the system resolver configuration; `nslookup` — quick interactive or one-shot lookup, terse output, common on Windows too; `resolvectl` — what the local systemd-resolved stub sees: per-link DNS servers (`resolvectl status`) and the system lookup path (`resolvectl query`). Examples: `dig example.com`, `dig +short example.com`, `dig MX example.com`, `dig @192.0.2.53 example.com`, `dig -x 192.0.2.10`, `nslookup example.com`, `nslookup example.com 192.0.2.53`, `resolvectl status`, `resolvectl query example.com`.
- [ ] **Step 4: Verify** in the container with `bind9-dnsutils` and `systemd-resolved` where available, against a local fixture resolver (e.g. `dnsmasq` serving `example.test` on 127.0.0.53/127.0.0.1); record versions; answers for `example.com` are fixture substitutes, labeled simulated.
- [ ] **Step 5: Run.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(content): add Linux DNS resolution lesson`.

### Task 5: Path and ports lesson (`ping`, `traceroute`, `tracepath`, `nc`, `curl`)

**Files:** Modify `content/v2/linux-networking.json`; Test `tests/learning-pilot.test.ts`.

**Interfaces:**
- Consumes: Task 1 helpers; module `linux.networking`.
- Produces: lesson `linux.path-ports` (networking position 3); competencies `linux.test-reachability`, `linux.trace-path`, `linux.test-tcp-port`, `linux.test-http`; commands `linux.ping`, `linux.traceroute`, `linux.tracepath`, `linux.nc`, `linux.curl`; concepts `linux.when-ping`, `linux.when-traceroute`, `linux.when-tracepath`, `linux.when-nc`, `linux.when-curl`.

- [ ] **Step 1: Write the failing test** `it('adds the path and ports lesson')`, position 3, plus: the `linux.nc` command's `pitfalls` mention `OpenBSD`; accepted forms: `nc -zv 192.0.2.10 443` ↔ `nc -vz 192.0.2.10 443` ↔ `nc -z -v 192.0.2.10 443`; `ping -c 4 192.0.2.10` ↔ `ping -c4 192.0.2.10`; `curl -I https://example.com` ↔ `curl --head https://example.com`; `curl -v https://example.com` ↔ `curl --verbose https://example.com`. Counts: 3 modules, 8 lessons. (A lesson with 4 competencies is fine; 7–8 exercises.)
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Author.** Concept content to pin: `ping` — ICMP reachability and latency, says nothing about ports, ICMP may be filtered; `traceroute` — per-hop path (UDP probes by default, `-T` TCP, `-I` ICMP; needs root for some modes); `tracepath` — no root, also reports path MTU; `nc -zv` — whether a TCP port accepts connections, no application protocol; `curl` — the application layer: HTTP status, headers, TLS (`-I`, `-v`, `-w '%{http_code}'`). Mention `tracert` once in `linux.when-traceroute` as the Windows name.
- [ ] **Step 4: Verify** in the container with `iputils-ping`, `iputils-tracepath`, `traceroute`, `netcat-openbsd`, `curl` against loopback and a fixture `python3 -m http.server`; hop lists are fixture substitutes, labeled simulated; record versions.
- [ ] **Step 5: Run.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(content): add Linux path and ports lesson`.

### Task 6: Choosing the diagnostic tool lesson

**Files:** Modify `content/v2/linux-networking.json`; Test `tests/learning-pilot.test.ts`.

**Interfaces:**
- Consumes: Task 1 helpers; commands from Tasks 4–5 and existing `linux.ss`, `linux.ip`.
- Produces: lesson `linux.choose-tool` (networking position 4, `intermediate`); competencies `linux.choose-dns-tool`, `linux.choose-path-tool`, `linux.diagnose-layered`.

- [ ] **Step 1: Write the failing test** `it('adds the scenario lesson with one tool per symptom')`: `expectTypedLesson('linux.choose-tool', { moduleId: 'linux.networking', position: 4, difficulty: 'intermediate', prerequisiteIds: ['linux.socket-inspection', 'linux.addresses-routes', 'linux.dns-resolution', 'linux.path-ports'], ... })`; for every typed exercise, `name = canonical.split(' ')[0]`, the prompt does not contain `name` as a word, and every alternative starts with `name + ' '`; the tools across canonicals include at least `dig`, `resolvectl`, `ping`, `tracepath` or `traceroute`, `nc`, `curl`, `ss`; exactly one `troubleshooting` exercise with ≥ 5 steps, last step `onCorrect` `{ type: 'complete', success: true }`, whose step observations in order come from `ip route`, `ping`, `dig`, `nc`, `curl`. Counts: 3 modules, 9 lessons.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Author.** Scenarios phrased by symptom and need, each with a single defensible tool (example: "Ask resolver 192.0.2.53 directly for the A record of api.example.com and show the full answer section." → `dig @192.0.2.53 api.example.com`; "Determine which DNS servers the host currently uses for eth0." → `resolvectl status eth0`; "The host answers echo requests but the service on TCP 443 may be closed; test only whether the port accepts a connection." → `nc -zv 192.0.2.10 443`). The troubleshooting steps use choice answers on the simulated observations, as in `linux.diagnose-no-default`.
- [ ] **Step 4: Verify** each accepted form runs in the Task 4–5 container setup.
- [ ] **Step 5: Run** `make check`. Expected: exit 0, including "seeds the pilot twice".
- [ ] **Step 6: Commit** `feat(content): add Linux diagnostic tool choice lesson`.

### Task 7: Publish to production

**Files:** Modify `docs/runbooks/content-authoring-v2.md` (verification record: versions, container setup, limitations such as systemd).

- [ ] **Step 1: Seed `netdrill-prd`** following the runbook's production section (chmod 600 scratch env file, 1-day token, delete afterwards). Expected: `Learning seed completed. Packs: 1. Submitted entities: N.` with N > 64.
- [ ] **Step 2: Confirm counts:** `turso db shell netdrill-prd "select kind, count(*) from learning_entities group by kind"` shows 9 lessons and ≈ 69 exercises.
- [ ] **Step 3: Commit** `docs: record muscle-memory lessons verification` after `make check` exit 0; push `main`.
