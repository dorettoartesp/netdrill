# ADR-0007 Isolate learning storage and require an explicit reset

- **Status:** ACCEPTED
- **Date:** 2026-11-28
- **Deciders:** NetDrill project owner
- **Consulted:** NetDrill implementation team

## Context and Problem Statement

The learning model adds instructional entities, attempts, review evidence, and lesson progress to the existing libSQL deployment. The command-centric migration previously dropped legacy tables when its version marker was absent. Deployment and startup need to preserve data throughout v2 development and cutover.

## Decision Drivers

- Preserve command-centric content and progress during the v2 rollout.
- Allow a fresh installation or an explicitly authorized rebuild.
- Isolate lesson and exercise history from pack imports and startup.

## Considered Options

1. Replace the existing database schema on startup using a version bump.
2. Add independently versioned learning tables and a separate reset command.

## Decision Outcome

Use an independently versioned `learning_*` schema. Initialization uses an additive transaction on the configured libSQL database. The legacy initializer accepts its supported marker or initializes a fresh database, including a recognized learning-only schema. An explicit, target-bound reset removes only owned learning tables under a write transaction.

### Positive Consequences

- Existing content packs and associated progress remain available while the learning experience is developed.
- Database operators can rebuild learning storage on a chosen target without altering unrelated data.

### Negative Consequences / Trade-offs

- Command-centric and learning storage coexist during the rollout.
- Recovering removed history requires a database backup.

## Pros and Cons of Options

### Replace on startup

- A single schema would reduce temporary coexistence work.
- Startup could erase data after a misconfigured deployment or an unexpected version marker.

### Independent learning schema

- Separate lifecycle and version markers let the application add learning storage without rewriting existing records.
- The team must explicitly plan content reimport and legacy decommissioning during cutover.
