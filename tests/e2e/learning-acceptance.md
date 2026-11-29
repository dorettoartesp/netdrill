# Socket inspection pilot acceptance

## Procedure

Use a fresh database seeded by `npm run db:seed-learning` and the deployment configuration in the [release runbook](../../docs/runbooks/netdrill-v2-release.md). Record the application revision, database environment, browser version, viewport and result. Use an ephemeral learner session and keep authentication material out of evidence.

| Check | Expected behavior |
| --- | --- |
| Sign in, signed and anonymous routes | Anonymous learning APIs reject requests, and signed routes are available after login. |
| Learn and Reference | An advanced example opens directly. Concept, command flags, and worked examples retain their authored order and simulated labels. |
| Guided and blind practice | The guided example can show its example answer. Blind exercise traffic omits authored private answers, and an accepted alternative works. |
| Keyboard and mobile controls | Enter inserts a newline in a multiline field. Ctrl+Enter or Validate submits. The standalone `:done` works on desktop and mobile. |
| Output and diagnosis | Interpret output, then complete the authored two-step diagnosis. Results are labeled simulated. |
| Review | First enrollment records a schedule after successful assessment. Only due entries join the due queue. Reload restores attempts. A duplicate review action has the original outcome. |
| Save retry | A retryable error preserves the response, and saving again produces one committed action. |
| Import | Dry run reports changes without persistence. Reimport retains progress. A rejected upload cannot confirm. |
| Reset | A mismatching target is refused. Verify only against a disposable database. |
| Accessibility | Repeat at 390, 768 and 1440 px, use light/dark themes, and check keyboard focus, accessible control names and page overflow. |

## Release evidence

Record local and hosted HML results independently. Production smoke evidence belongs after owner approval of the target. Disposable Linux command verification and owner acceptance must be recorded before expanding the content catalog.

### Repeatable local browser check

With the disposable production-mode app running, set `ORIGIN` to its loopback URL and `APP_PIN` to the disposable account PIN. Use an installed Playwright module through `PW_MODULE` and an installed Chrome executable through `CHROME_PATH`. This check writes learner history and reimports the pilot, so run it once against each newly seeded fixture.

```bash
ORIGIN=http://localhost:3319 PW_MODULE="$PLAYWRIGHT_MODULE" \
  CHROME_PATH="$(command -v google-chrome)" node tests/e2e/learning-browser.cjs
```

### Local candidate evidence (2026-11-29)

- Built Next.js candidate with Node 24.22.3. The four gates passed, including 356 tests across 50 files. Auth regressions first failed as expected and then passed after requiring explicit production configuration and signed sessions in transitional API handlers.
- Fresh SQLite file, manually seeded with one pack and 28 entities. Chrome 158 passed at 390, 768 and 1440 px across Home, Learn, Reference, Practice, Review and Import. Verified direct advanced example selection, theme toggle and visible keyboard focus. The check does not constitute a full accessibility audit.
- Chrome verified signed PIN login and invalid-cookie rejection for all learning API families and the transitional dotted manual endpoint. The blind response excluded canonical and alternative strings. Guided typing, multiline Enter, Ctrl+Enter, typed `:done` at desktop and mobile widths, output interpretation and the two-step diagnosis passed.
- A simulated first save failure preserved the blind answer. Retry accepted the authored alternative, and reload restored completion. First-review enrollment reached the scored exercise; replaying its final action kept the outcome and persisted one review event and one schedule. The future schedule stayed out of the due queue. Successful dry-run and reimport retained the completed lesson and review state.
- A mismatched reset target was refused against the disposable SQLite configuration. The fixture still contained 28 entities, one review event, one schedule and one lesson status after the refusal.
- A separate, initially empty loopback libSQL 0.24.32 server passed the browser acceptance sequence through the HTTP protocol. Post-run counts matched SQLite. This checks the client transport against a disposable server; it does not verify hosted HML networking, credentials or deployment configuration.
- A disposable Debian 13 container with its network disabled ran all 16 published `ss` and `lsof` example forms against short-lived loopback fixtures. Verified iproute2 6.15.0 and lsof 4.99.4 in the container, in addition to the enrolled host verification versions. This was a maintainer check, not an application lab.
- The production-only npm audit reported one critical Next.js finding and one high severity PostCSS finding. Remediation and a fresh audit remain release requirements. Hosted HML execution, owner acceptance and approved production cutover are pending.

### Dependency remediation verification (2026-11-29)

- Upgraded to Next.js 15.5.29 with PostCSS 8.5.34 and Vitest 4.1.12 with Vite 8.4.0. Full and production-only npm audits returned zero findings.
- The framework build initially failed at its new asynchronous request-property boundary. After migrating request properties and cookies, the production build, type checking and `make check` passed with 356 tests. Kept JSX handling explicit in the Vitest configuration.
- Re-ran the tracked Chromium acceptance against a newly seeded SQLite database on the upgraded production build. Signed login, six routes at all three widths, practice and retry, first review and replay, and reimport passed. Hosted HML is still pending.
- Added page-entry authentication for the dotted legacy manual route before opening storage. The missing- and invalid-session regressions failed before the guard and passed afterward.
