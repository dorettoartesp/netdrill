# Linux starter lessons — design

Status: approved by owner, 2026-11-29.

## Intent

The owner wants a small amount of additional study content to test the deployed NetDrill v2 on a mobile phone. Linux and Linux networking come first; Docker, Kubernetes, PostgreSQL and Scrum follow after the mobile test.

## Goals

- Add two foundation lessons to the existing pack `content/v2/linux-networking.json`:
  - **Linux → Processes:** `ps`, `pgrep`, `kill`; about three competencies and six to eight exercises.
  - **Linux Networking → Addresses and Routes:** `ip addr`, `ip route`; about three competencies and six to eight exercises.
- Across both lessons, cover every exercise type at least once: `guided-typing`, `command-recall`, `flag-recall`, `fill-argument`, `command-correction`, `concept-recall` (choice), `output-interpretation` and `troubleshooting`.
- Seed the updated pack into the production database with `npm run db:seed-learning`; existing progress is preserved.

## Non-goals

- Docker, Kubernetes, PostgreSQL and Scrum content.
- Application code, schema or UI changes; no redeploy.

## Anti-goals

- Incorrect flags, defaults or output columns presented as fact.
- Changing existing entity or exercise IDs of the Socket Inspection pilot.

## Constraints

- Pack must validate against `src/lib/learning/content.ts` (import preview passes with no structural or reference issues).
- Flags and defaults verified against the official manual pages (procps-ng, util-linux/coreutils `kill`, iproute2 `ip-address(8)`, `ip-route(8)`); example commands run once in a disposable Linux container. Authored output is labeled simulated.
- English, formal technical register, as for all UI content.

## Approaches

1. **Extend the existing pack (chosen).** One file, one `linux` topic, no cross-pack topic questions.
2. Separate pack per lesson. Rejected: two packs sharing the `linux` topic slug adds merge risk for no benefit.
3. Convert v1 `content/seed/linux.json`. Rejected: v1 lacks competencies and graded exercises, so it is slower than authoring.

## Left to the builder

Exact competency wording, exercise prompts, number of examples per command, and the Linux module structure (a new `linux.processes` module alongside `linux.networking`).
