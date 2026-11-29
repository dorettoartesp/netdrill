# NetDrill

NetDrill teaches infrastructure skills through guided lessons, recall exercises, scheduled review, and a technical reference. The v2 pilot covers Linux Networking socket inspection with `ss` and `lsof`. Scenarios use simulated output, and the application never executes submitted commands.

## Run the pilot locally

Install dependencies, load the access PIN and signing secret into your shell, and select a fresh local SQLite file. Use `.env.local.example` as a reference for local configuration.

```bash
npm install
npm run db:seed-learning
npm run dev
```

Open the local application and sign in. Start with **Learn → Socket Inspection**. Use **Practice** for guided and blind recall, **Review** for scheduled exercises, and **Reference** for Linux command usage. In a multiline response, Enter inserts a line and Ctrl+Enter submits. Entering `:done` by itself finishes without recall.

## Author content and maintain the pilot

- Open `/import` to validate and preview a `netdrill.pack/v2` file before committing it. Reimporting the same stable IDs preserves progress.
- Use the [content authoring runbook](docs/runbooks/content-authoring-v2.md) for the schema, example pack and validation workflow.
- Use `make check` for lint, static analysis, tests, secret scanning and portability. Use `make prototypes` to open the interactive prototype gallery.
- Use the [release runbook](docs/runbooks/netdrill-v2-release.md) for the isolated demonstration, acceptance, deployment and rollback workflow.
- During evaluation, the original command-centric application remains available at `/legacy` and `/legacy/import`. See [development notes](docs/DEVELOPMENT.md).

## License

Apache 2.0.
