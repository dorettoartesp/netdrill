# Upgrade the release toolchain for dependency advisories

- Status: Accepted
- Date: 2026-11-29

## Context and Problem Statement

The release audit identified advisories in Next.js 14, PostCSS, and the Vitest test toolchain. The supported patch ranges require upgrading the framework and test runner.

## Decision Outcome

Use Next.js 15.5 with its matching lint configuration, PostCSS 8.5.34 or a compatible patch, and Vitest 4.1 with its matching coverage provider. Resolve the framework's transitive PostCSS version from the same audited range. Await App Router request properties and cookies according to the framework contract. Keep the existing React and styling stack.

Vitest's bundler requires Node.js 20.19 or later on the 20.x line, or Node.js 22.12 or later. Re-run audit, type checking, the production build, and acceptance after updates.
