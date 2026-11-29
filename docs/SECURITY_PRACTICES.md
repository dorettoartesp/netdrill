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
