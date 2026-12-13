---
name: debug-app
description: "Find the current project's running build, logs, state and commands for a local investigation."
---

# Trace this project's runtime

Identify the running revision, actor, service and data owner. Follow one operation from input to observable result using available logs, traces or a debugger. Inspect a neighboring successful operation. Capture the earliest differing value with sensitive fields removed.

## First-run setup (fill in when the project runtime exists)

> **For the LLM on first run:** Replace the placeholders below with verified process names, log file paths, local state inspection commands, and production observability destinations once the project's services exist. Never invent a port, path, credential, or command.

- **Local dev command & bound address:** `<e.g. bun run dev:server -> http://127.0.0.1:<port>>`
- **Local redacted log file:** `<e.g. .logs/server.ndjson (gitignored, sensitive keys redacted)>`
- **One-shot local state inspector:** `<e.g. bun run debug:state --tenant <id> --event <prefix>>`
- **Request / trace correlation:** `<how to correlate a single request across client, server, and DB>`
- **Production logs & traces:** `<service name -> observability destination / datasets>`

## Investigating checks and rules

- For custom Oxlint rule failures, run `bunx vitest run packages/oxlint-plugin/plugin.test.ts`.
- For a failed check, run the specific failing script from `package.json` (`bun run typecheck`, `bun run lint:types`, `bun run lint:patterns`, `bun run format:check`, `bun run knip`, `bun scripts/check.ts`, `bun run test`). Keep the first diagnostic. Use `bun run lint:changed` for fast feedback on local edits and `bun run check` before handing off.

## When the runtime changes

Keep this file updated with verified process names, log locations, how to correlate one request, and a safe way to reproduce the project's most common failure. Use [boundary diagnosis](references/boundaries.md) when a status and its effect disagree. Keep logs, heap dumps and credentials out of source control.
