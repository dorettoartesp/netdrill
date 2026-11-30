# Linux muscle-memory lessons — design

Status: approved by owner, 2026-11-30.

## Intent

The owner wants to train Linux and Linux networking commands until typing them is automatic. Their stated pain point: they never know *when* to use `dig`, `traceroute`, `nslookup`, `nc` and similar tools. The lessons must therefore train two reflexes: the command syntax, and the choice of tool for a given symptom. Docker, Kubernetes, PostgreSQL and Scrum stay out of scope for now.

## Goals

- Add six lessons to the existing pack `content/v2/linux-networking.json`:
  1. **Services and logs:** `systemctl`, `journalctl`.
  2. **Files and search:** `find`, `grep`, `tail`.
  3. **Disk and memory:** `df`, `du`, `free`.
  4. **DNS resolution:** `dig`, `nslookup`, `resolvectl`.
  5. **Path and ports:** `ping`, `traceroute`/`tracepath`, `nc`, `curl`.
  6. **Choosing the diagnostic tool:** scenario-only. Each prompt describes a symptom and the answer is the typed command that tests it. Covers lessons 4 and 5 plus the existing `ss` and `ip` content. Ends with a layered `troubleshooting` exercise: route (`ip route`) → reachability (`ping`) → name (`dig`) → port (`nc`) → application (`curl`).
- About 7–8 exercises per lesson, about 45 in total.
- Typed exercises dominate: about 75% of each lesson uses `guided-typing`, `command-recall`, `flag-recall`, `fill-argument` or `command-correction`. Choice-type exercises are kept to short concept checks and output interpretation.
- Each networking command gets one "when to use" concept that names the symptom it tests and the layer it covers.
- Seed the updated pack into production database `netdrill-prd` (see `docs/runbooks/content-authoring-v2.md`); existing progress is preserved.

## Non-goals

- Docker, Kubernetes, PostgreSQL and Scrum content.
- Application code, schema or UI changes; no redeploy.
- Windows tools. `tracert` is mentioned only to say the Linux equivalent is `traceroute`/`tracepath`.
- Packet capture (`tcpdump`) and SSH; candidates for a later lesson.

## Anti-goals

- Incorrect flags, defaults or output columns presented as fact.
- Accepted answers that reject equivalent correct forms (the 2026-11-29 fix `a24d4b5` shows this happens; every typed exercise lists the common equivalent forms).
- Changing existing entity or exercise IDs.
- Scenario prompts that leak the answer (for example naming the tool in the symptom).

## Constraints

- Pack must pass `parseLearningPack`, `validateReferences` and `auditLearningPack` with no issues, as in `tests/learning-pilot.test.ts`.
- Flags and defaults verified against the upstream manuals: systemd (`systemctl(1)`, `journalctl(1)`), findutils `find(1)`, GNU grep, coreutils `tail(1)`/`df(1)`/`du(1)`, procps-ng `free(1)`, BIND `dig(1)`/`nslookup(1)`, systemd `resolvectl(1)`, iputils `ping(8)`/`tracepath(8)`, `traceroute(8)`, the netcat variant chosen by the builder (OpenBSD netcat recommended, as on Debian/Ubuntu), curl `curl(1)`. Each source records its version.
- Every example command and accepted answer form is run once in a disposable `debian:stable` container against fixtures the container owns. Network commands target loopback or a container-local service where possible; external results (resolvers, hops) are fixture substitutes labeled simulated. `systemctl`/`journalctl` need a systemd-enabled container or are verified against the manual plus a documented limitation.
- English, formal technical register.
- TDD: each lesson gets a failing test in `tests/learning-pilot.test.ts` first, mirroring the 2026-11-29 tests.

## Approaches

1. **Per-tool lessons only, each with its own "when to use" note.** Simple, but the comparison between tools stays scattered, and the owner's actual problem (choosing between tools) is never practiced directly.
2. **Per-tool lessons plus a final scenario lesson (chosen by owner, 2026-11-30).** The tool lessons train syntax; the scenario lesson trains tool choice with typed answers, so the decision also becomes muscle memory.
3. Separate pack per area. Rejected (as on 2026-11-29): several packs sharing the `linux` topic slug add merge risk for no benefit.

## Decided by the owner

- Approach 2, all six lessons, Linux and Linux networking only.
- Goal is muscle memory: typing over choosing.
- **One tool per scenario.** Each lesson 6 scenario is written so exactly one tool fits (for example "query resolver 1.1.1.1 directly and show the ANSWER section" → `dig @1.1.1.1 <name>`, not `nslookup`). Accepted alternatives cover only equivalent forms of that tool's command (flag order, combined flags). The "when to use" concepts in lessons 4 and 5 state what distinguishes `dig`, `nslookup` and `resolvectl`, and `traceroute` from `tracepath`, so the scenarios have a defensible single answer.
- **Seed production directly.** Once the tests pass and the container verification is done, the builder seeds `netdrill-prd` without a prior owner review. Later corrections to assessed behavior use new exercise IDs.

## Builder's calls (proposed)

- Modules: lessons 1–3 in a new `linux.system` module (position 2); lessons 4–6 appended to `linux.networking`.
- Lesson 6 lists lessons 4 and 5 and `linux.socket-inspection`/`linux.addresses-routes` as prerequisites; lessons 1–5 have none.
- Difficulty `foundation` for 1–5, `intermediate` for 6, if the schema allows it.

## Left to the builder

Exact competency wording, exercise prompts and IDs (topic-prefixed, stable), number of examples per command (3–5), which netcat variant to document, and the systemd verification method.
