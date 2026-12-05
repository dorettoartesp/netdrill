# Security Practices — NetDrill

## 1. Secrets and Credential Protection
- **Zero Secrets in Git:** All secrets (`TURSO_AUTH_TOKEN`, `APP_PIN`, etc.) are injected strictly via environment variables or secret vaults.
- **Automated Leaks Detection:** Gitleaks scans history and staged commits on every `make check` and pre-commit hook. The three fingerprints in `.gitleaksignore` identify Docker tutorial sample output in the original seed commit. The scan still checks other findings in that file and commit.
- **Static Application Security Testing (SAST):** Semgrep runs rules in `.semgrep/rules.yml` enforcing secure coding standards.

## 2. Authentication and Session Management
- **PIN Configuration:** Set `APP_PIN` through the environment. `APP_PASSWORD` remains a compatibility alias. Sign-in requires an explicit PIN and, in production, an explicit `SESSION_SECRET`. Learning and transitional command-centric API handlers independently verify session signatures before reading or writing data.
- **Secure Cookie Flags:** The session cookie is emitted with `HttpOnly`, `SameSite=Lax`, and `Secure` (in production), preventing XSS token theft.

## 3. Database Security
- Turso DB connections utilize HTTPS/TLS and token-based authentication.
- All SQL queries use parameterized arguments (`args: [...]`) to completely prevent SQL injection vulnerabilities.
- The learning reset CLI validates a target-specific identifier and confirmation before writes. Every remote target requires the production authorization flag. Connection URLs, credentials, and driver errors are excluded from reset command output.
- Ownership and external foreign keys are checked under the reset write lock. The reset drops only the learning tables enumerated in the application allowlist.

## 4. Learning release dependency checks
- Run the full dependency audit at release time. The CI job fails on any production dependency finding and on high or critical findings in the complete development dependency tree.
- On 2026-12-05, the registry audit identified compatible fixes for cross-spawn (7.1.2) and minimatch (11.0.10); apply the npm-generated lockfile changes without forcing a major upgrade. The remaining moderate finding in glob (GHSA-c6wh-w8c3-cv3g) propagates through the development-only ESLint/rimraf dependency chain. It affects absolute ignore patterns with braces in root or cwd. Production-only audit reported zero findings. Migrate the legacy lint toolchain separately rather than force an incompatible major upgrade as part of curriculum navigation.
- The authenticated HTTP smoke test uses an isolated SQLite catalog and ephemeral credentials. It must not contact the production database or change deployed settings.
