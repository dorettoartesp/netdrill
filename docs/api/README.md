# API Contracts & Interface Specifications

Guidelines for designing, versioning, and managing external and internal service contracts.

## 1. Contract-First Engineering
- When building APIs (REST, GraphQL, gRPC), contracts must be specified before client integration begins.
- API definitions belong under `docs/api/` (e.g., `openapi.yaml`, `schema.graphql`, or `*.proto`).

## 2. Backward Compatibility & Evolution
- Breaking changes require a new API version path prefix (e.g., `/api/v2/`).
- Fields should be marked deprecated before removal across at least one minor release cycle.
- Schemas must strictly validate inputs at system boundaries before payload dispatch to domain services.

## 3. Content pack contracts

- [Command and procedure pack schema](pack.schema.json) for `netdrill.pack/v1`.
- [Learning pack authoring API](learning-contract.md).
- [Learning pack schema](learning-pack.schema.json) and [minimal learning pack](learning-pack.example.json) for `netdrill.pack/v2`.

Regenerate both schemas with `npm run content:schema`. The v2 parser also checks constraints such as topic prefixes and unique entity IDs that the generated JSON Schema cannot express. Shell commands and typed answers are stored as authored text.
