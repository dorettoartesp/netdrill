# NetDrill v2 pilot release

The release candidate contains the Linux Networking socket inspection curriculum. Practice and review use authored examples and simulated output, with no execution of learner commands. Until owner acceptance and release approval, the candidate stays on the learning branch and the current production environment stays on its existing deployment.

## Fresh local demonstration

From the learning worktree, use a new directory and an explicitly selected SQLite file. Load the local environment first and make sure it contains a PIN and signing secret. For a production-mode demonstration, use a fresh local configuration and avoid reusing an existing application database.

```bash
demo_dir="$(mktemp -d)"
export TURSO_DATABASE_URL="file:${demo_dir}/netdrill.db"
unset TURSO_AUTH_TOKEN
export ENVIRONMENT=local
npm run db:seed-learning
npm run build
npm start -- --hostname 127.0.0.1 --port 3319
```

Open the loopback server on port 3319 and sign in with the configured `APP_PIN`. Open **Learn → Socket Inspection** to navigate examples and flags. Follow a guided item into **Practice**, try a blind recall and the two-step socket diagnosis, and then open **Review** for the scheduling workflow. Use **Import** to preview the original seed pack, then reimport it to verify existing progress stays intact. See the [acceptance checklist](../../tests/e2e/learning-acceptance.md) for expected observations.

## Hosted HML rehearsal

1. Select a newly provisioned HML deployment and a dedicated empty database. Record their non-secret names, the source commit, and the prior target before switching any configuration.
2. Inject the intended `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `APP_PIN`, and `SESSION_SECRET` from the HML secret store. Set `ENVIRONMENT=hml`. Keep the previous deployment and database available as rollback targets.
3. Run gates against the candidate and deploy the built application to the HML target. Run `npm run db:seed-learning` with the HML database configuration explicitly selected. Run the checklist and record actual pass/fail results there alongside the commit, browser and environment.
4. Repeat the sample command checks in a separately provisioned, disposable Linux instance. Provisioning a verification instance for maintainers is separate from application functionality.
5. Request owner acceptance against the HML candidate. The local candidate and any local libSQL protocol rehearsal do not substitute for hosted HML verification.

## Production cutover and rollback

Production requires explicit approval of the deployment and database targets. Prefer a fresh production database. Seed the pilot explicitly before routing traffic; normal startup, migration and deployment must not reset either schema. Keep the previous deployment and connection configuration ready to restore. Before switch, review input limits, authentication and dependency audit findings against the release candidate. A candidate with unresolved security blockers remains unpublished.

After the switch, check anonymous rejection, signed login, curriculum, practice scenario, review, and read-only import preview. Collect status and timing without logging PINs, tokens, learner answers or pack contents. If the smoke check fails, restore the prior deployment and its database configuration together, then verify the original health and signed entry points. A backup restore is a separate data recovery operation; switching back does not copy or merge pilot history.

For intentionally disposable targets, follow the [explicit learning reset procedure](learning-reset.md). The command requires independently confirmed target identity and a confirmation string. Remote resets additionally require the explicit production authorization switch even when labeled HML. Never use reset as a deploy or rollback shortcut.

## Current candidate status

The tested candidate passed local SQLite and disposable loopback libSQL HTTP rehearsal. The production-only dependency audit still reports one critical Next.js finding and one high severity PostCSS finding. Resolve these findings and repeat all release gates before any hosted publication.
