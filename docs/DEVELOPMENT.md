# Development Guide — NetDrill

## 1. Prerequisites
- Node.js >= 20.x (Current LTS: v24.x)
- npm >= 10.x
- Make (GNU Make)
- Git

## 2. Quickstart
```bash
# 1. Install dependencies
npm install

# 2. Run automated test suite
npm test

# 3. Start local development server
npm run dev

# 4. Run the full quality gate (lint, tests, SAST, gitleaks, portability)
make check
```

## 3. Makefile Targets
- `make dev`: Starts the Next.js local development server (`npm run dev`).
- `make lint`: Runs ESLint and Next.js static analysis (`npm run lint`).
- `npm run db:seed`: Imports the starter content packs in `content/seed/` (idempotent; keeps progress). Uses `TURSO_DATABASE_URL` when set, otherwise `local.db`.
- `make test`: Runs automated test suite via Vitest (`npm test`). React components are tested by rendering them to static markup with `react-dom/server` in the node environment (see `tests/mobile-*.test.tsx`); keep interaction logic in pure exported helpers so it can be unit-tested without a DOM.
- `make check`: Inviolable quality gate enforcing lint, SAST Semgrep, Gitleaks, Vitest tests, and zero hardcoded host paths.

## 4. Database initialization

Run `npm run db:migrate` to initialize the command-centric schema in the configured database. A database with an unsupported legacy schema requires a compatible application version or a fresh database. Learning consumers initialize their independent schema with `initializeLearningStorage(db)`. Local integration tests can use isolated in-memory libSQL clients for atomic initialization and reset behavior.

Run `npm run db:seed-learning` to import the bundled socket inspection pilot. See the [learning authoring runbook](runbooks/content-authoring-v2.md) for pack verification and seed behavior.

Use the [learning reset runbook](runbooks/learning-reset.md) for an explicitly authorized learning rebuild.
