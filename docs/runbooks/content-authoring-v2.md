# Authoring a learning pack

Use the [Linux socket inspection pilot](../../content/v2/linux-networking.json) as the full reference and the [JSON Schema](../api/learning-pack.schema.json) as the input contract. The [copyable prompt](../../prompts/gerador-conteudo.md) summarizes the workflow. The prompt builder embeds the live schema and a small linked example.

## Develop and verify

1. Define measurable competencies and choose which prompts can demonstrate unaided success. Start with concepts and command defaults. Progress through simple options, combinations, interpretation and a simulated diagnostic.
2. Assign stable topic-prefixed IDs to entities. Link lessons, concepts, practice and versioned primary sources. Keep entity positions and step IDs stable across editorial corrections. Use a new exercise ID for changes to assessed behavior after attempts exist.
3. Verify flags, defaults, selection rules, argument syntax and output columns against the stated manual and platform. Run read-only examples in disposable Linux against fixtures you own. Keep verification output limited to those fixtures. Mark authored command output and diagnostic observations as simulated and record the actual tool versions and environment limitations.
4. Give each option and argument an explanatory token binding. Explain how the expected rows inform the next diagnostic decision. For rich commands, aim for 8–15 distinct examples and at least three use cases and pitfalls where they add instructional value.
5. Preview the pack using the signed [learning import API](../api/learning-contract.md). Correct structural and reference issues and review editorial warnings. Apply the validated pack and retain its source and verification record.

## Seed the bundled pilot

Run `npm run db:seed-learning` from the repository root. It uses `TURSO_DATABASE_URL` when set and otherwise opens `local.db`. For a separate local catalog, run the following command in a scratch workspace or use a new database filename.

```sh
TURSO_DATABASE_URL=file:learning-pilot.db npm run db:seed-learning
```

The command reads the JSON files in `content/v2/` in filename order and uses the same merge semantics as the import API. Each pack is imported in its own transaction. The summary counts submitted entities, including unchanged records. Repeating the seed preserves existing attempts, review state and lesson progress. The seed runs only when invoked.

The production deployment reads the Turso database `netdrill-prd`; `netdrill-v2` is not used by the site. To seed production, write `TURSO_DATABASE_URL` (`turso db show netdrill-prd --url`) and a short-lived `TURSO_AUTH_TOKEN` (`turso db tokens create netdrill-prd --expiration 1d`) to a chmod 600 scratch file, source it, run the seed, delete the file, and confirm the counts with `turso db shell netdrill-prd "select kind, count(*) from learning_entities group by kind"`.

## Pilot verification

The pilot references [iproute2 6.19.0 ss(8)](https://raw.githubusercontent.com/iproute2/iproute2/v6.19.0/man/man8/ss.8) and [lsof 4.99.4 lsof(8)](https://raw.githubusercontent.com/lsof-org/lsof/4.99.4/Lsof.8). All 16 command examples were checked on Linux with the corresponding installed versions using a short-lived Python process with a TCP listener, one established connection and a bound UDP socket. All endpoints were on IPv4 loopback. Verification substituted test-owned ports and the fixture PID and retained only fixture observations. The Docker daemon was unavailable and the user-mapped network namespace could not be created, so the check ran on the development host.

## Starter lessons verification

The process inspection and addresses and routes lessons reference [procps-ng 4.0.4](https://gitlab.com/procps-ng/procps/-/tree/v4.0.4/man) `ps(1)`, `pgrep(1)` and `kill(1)`, and [iproute2 6.15.0](https://github.com/iproute2/iproute2/tree/v6.15.0/man/man8) `ip-address(8)` and `ip-route(8)`. Every example command and accepted answer form was run in a disposable `debian:stable` container with those versions, against a short-lived `sleep` process owned by the container. The missing default route observation was reproduced by deleting the container's default route with the `NET_ADMIN` capability. Addresses, PIDs and gateway values in the pack are fixture substitutes, and all terminal output is labeled simulated.

## Muscle-memory lessons verification

The services and logs, files and search, disk and memory, DNS resolution, path and ports, and diagnostic tool choice lessons reference systemd 257.13 `systemctl(1)`, `journalctl(1)` and `resolvectl(1)`, GNU findutils 4.10.0, GNU grep 3.11, GNU coreutils 9.7, procps-ng 4.0.4 `free(1)`, BIND 9.20.30 `dig(1)` and `nslookup(1)`, iputils 20240905 `ping(8)` and `tracepath(8)`, traceroute 2.1.6, OpenBSD netcat 1.229 (`netcat-openbsd`) and curl 8.14.1, as packaged in Debian 13.8 (`debian:stable`). Every example command and accepted answer form was run in disposable `debian:stable` containers:

- `systemctl` and `journalctl` ran in a privileged container that booted systemd, against a fixture `nginx.service` backed by a short-lived Python HTTP server.
- `dig`, `nslookup` and `resolvectl` queried a `dnsmasq` fixture on 127.0.0.2 that served `example.com` with documentation addresses; `resolvectl` was pointed at it with a per-link DNS setting.
- `ping`, `tracepath`, `traceroute`, `nc`, `curl` and `ss` targeted loopback and a fixture HTTP server on 127.0.0.1:18080. Filtered-port behavior was reproduced against the unrouted documentation address 192.0.2.1.

Remote hops, resolver answers, file sizes, memory figures and log lines are fixture substitutes that use only RFC 1918, RFC 5737 and RFC 2606 values, and all terminal output is labeled simulated. One rejected form found during verification was excluded: `journalctl -p error` (systemd accepts `err` or `3`).
