# Architecture — NetDrill

## 1. System Overview
NetDrill is a responsive, web-based technical command and configuration drill platform designed to build muscle memory through spaced repetition (SuperMemo-2). The system targets Linux administration, computer networking, and FortiGate firewall configurations, while providing a domain-agnostic schema capable of accommodating any CLI or configuration syntax (e.g., Kubernetes, PostgreSQL).

## 2. Core Architectural Layers

```text
+-------------------------------------------------------------------------+
|                        Presentation Layer (Next.js)                     |
|  - App Router (/page, /login, /import)                                  |
|  - Terminal & Muscle Memory Drill Engine (Prompt, Mobile Accessory Bar) |
|  - Dual Theme Engine (Light & Dark WCAG AA Compliant)                   |
+------------------------------------+------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|                         Domain & Application Layer                      |
|  - Spaced Repetition Engine (calculateSM2)                              |
|  - Session Queue Builder (buildSessionQueue)                            |
|  - Line-by-Line Syntax Validator (compareBlock, normalizeLine)          |
|  - Bulk Ingestion Engine (importBulkData)                               |
+------------------------------------+------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|                        Infrastructure & Persistence                     |
|  - Turso DB / libSQL Serverless Client (@libsql/client)                 |
|  - SQLite In-Memory / Local File Fallback (file:local.db)                |
|  - DDL Schema & Database Migrations (runMigrations)                     |
+-------------------------------------------------------------------------+
```

## 3. Background Job Anticipation (Architecture Invariant)
In accordance with `AGENTS.md` (Section 1.9), the system decouples synchronous HTTP requests from background processing:
- Heavy bulk imports (`/api/import`) and dataset re-indexing process records in decoupled batch chunks.
- As the user base expands, spaced repetition queue pre-calculations and historical analytics are scheduled via background worker routines without blocking user interaction threads.

## 4. Multi-Tier Environment Strategy
- **`local`:** Uses local SQLite file (`file:local.db`) or local in-memory database with zero external dependencies.
- **`dev`:** CI/CD pipeline automated verification with `make check`, Semgrep, and Gitleaks.
- **`hml`:** Staging environment mirroring production on Vercel preview branches.
- **`prd`:** Production hosted on Vercel connected to Turso Cloud libSQL distributed database with secrets injected via environment variables.

## 5. Learning storage and coexistence

The legacy command-centric `schema_meta` version `2` stores `netdrill.pack/v1` content and progress. Learning storage has its own `learning_schema_meta` version `1` for `netdrill.pack/v2`. The application can initialize either schema first and preserve previously initialized data. Under an unsupported command-centric schema, startup refuses migration and the operator can select a fresh database or retain the compatible application version.

| Learning table | Stored fields |
| --- | --- |
| `learning_entities` | `id`, `kind`, `topic`, JSON `body`, `created_at`, `updated_at` |
| `learning_links` | Composite key of `from_id`, `to_id`, and `relation` |
| `learning_attempts` | `attempt_id`, `exercise_id`, `mode`, JSON `state` and optional `evidence`, `version`, `created_at`, `updated_at`, optional `completed_at` |
| `learning_review_events` | `review_id`, unique `attempt_id`, `exercise_id`, JSON `outcome`, `created_at` |
| `learning_review_state` | `exercise_id`, `repetitions`, `interval_days`, `ease_factor`, `due_at`, `updated_at` |
| `learning_lesson_progress` | `lesson_id`, `status`, `updated_at` |
| `learning_schema_meta` | `key`, `value` |

Independent entities use stable text identifiers. JSON bodies and state are stored as text. Write timestamps in ISO 8601 UTC format so ordering works consistently. Foreign keys describe the relationships and enforce them where supported. Consumers validate references before writing because foreign-key enforcement can vary by connection.

Learning pack imports validate incoming and retained references in the same transaction that writes entities and indexes their links. Preview and topic export read the catalog without initializing learning storage. Writes use a local file or a remote libSQL database because the libSQL 0.14 client detaches local in-memory connections for interactive transactions. The [authoring API](api/learning-contract.md) requires a signed session and serves packs containing authored answers.

See the [storage decision](adr/0007-isolate-learning-storage.md) and [reset runbook](runbooks/learning-reset.md).

### Learning workspace transition

The signed learning workspace is available at `/` and `/import`. Legacy drills and pack authoring remain available at `/legacy` and `/legacy/import` during validation. Bookmarked session queries on the former home route redirect to the legacy route. These paths continue to use the existing application database during the transition.

### Curriculum navigation

The learning catalog is browsed by topic, module, and lesson. The Learn route accepts topic, module, and search query parameters, validates selections against authored entities, and uses native disclosure elements to avoid a client-side tree dependency. Lesson completion counts reflect recorded lesson progress, not competency mastery. Recommendations use the existing prerequisite and evidence policy within the selected module. Practice accepts a curriculum scope (topic, module, or lesson ID); Reference and Review support topic selection. All scopes are read-only catalog filters. Exercise answers remain server-side and no schema migration or content reimport is required.
