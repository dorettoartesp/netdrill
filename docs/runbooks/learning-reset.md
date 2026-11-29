# Reset learning storage

The reset command permanently removes the catalog, attempts, review events, review schedules, lesson progress, and learning schema metadata from one selected database. The command-centric pack tables and unrelated database tables are preserved. The reset aborts if a foreign key outside learning storage references a learning table.

## Select the target

1. Pause application traffic and any import or seed process for the selected database. For a target with history to recover, take a database backup and confirm how to restore it before proceeding.
2. Set `TURSO_DATABASE_URL` and `ENVIRONMENT` from the intended environment configuration. For Turso, inject `TURSO_AUTH_TOKEN` separately through the environment.
3. Determine the target identifier independently of the reset command.

| Database | Identifier | Authorization |
| --- | --- | --- |
| Existing SQLite file | `file:` followed by the canonical absolute path of the database file | The `prd` and `production` environment labels require `--allow-production`. |
| Turso | The lowercase database hostname, such as `netdrill-hml.turso.io` | Every remote reset requires `--allow-production` because the environment label alone cannot establish that the remote database is disposable. |

Set `ENVIRONMENT` to one of `local`, `dev`, `hml`, `prd`, or `production`. The command requires an explicit connection URL. Supported targets are existing local SQLite files and direct Turso endpoints using a `libsql://` or `https://` URL without embedded credentials, query parameters, or routing overrides.

## Run the reset

For a disposable file named `local.db`:

```bash
ENVIRONMENT=local TURSO_DATABASE_URL=file:local.db \
  npm run db:reset-learning -- --target "file:$(realpath local.db)" --confirm RESET-NETDRILL-V2
```

For an explicitly authorized remote operation, with the connection configuration already loaded:

```bash
npm run db:reset-learning -- --target netdrill-hml.turso.io --confirm RESET-NETDRILL-V2 --allow-production
```

The CLI verifies the selected target before running schema writes. A successful reset removes the owned tables in one transaction. The next learning initialization recreates empty tables, after which the selected content packs can be reimported. Imports rebuild catalog content from stable IDs. Restoring attempt, review, or lesson history requires a database backup.

Startup, deployment, and command-centric migration do not invoke this command. For the decommissioning and cutover constraints, see the [NetDrill v2 implementation plan](../superpowers/plans/2026-11-28-netdrill-v2-learning.md).
