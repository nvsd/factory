---
name: test-app
description: "Launch this project, establish isolated data and exercise its first useful workflow."
---

# Operate this project

Identify the target from the user's request and the owning package. Reuse a healthy instance only after confirming the checkout, build, backend and data scope. Otherwise start the documented development command and retain its process handle. Read the actual bound address. A listening socket alone cannot establish readiness.

## First-run setup (fill in when the project runtime exists)

> **For the LLM on first run:** Replace the placeholders below with verified repository checks, tenant/data isolation conventions, programmatic auth/persona helpers, and the project's primary end-to-end workflow. Never invent a port, URL, credential, or command.

### Repository checks

From the repository root after `bun install --frozen-lockfile`:

```sh
bun run check           # typecheck, oxlint rules, format, knip, markdown links, unit tests
# Add verified project verification scripts as they are introduced:
# bun run verify        # full verification suite + architecture/bundle checks
# bun run test:mutations # mutation-probe gate (100% kill rate)
# bun run test:e2e      # parallel Playwright E2E suite
# bun run walk          # desktop + mobile Playwright walk on isolated disposable state
```

See [fixture choices](references/fixtures.md) for isolated test data and [recovery](references/recovery.md) for startup failures.

### Isolated test data, programmatic auth & agent access

- **Tenant / state isolation:** `<how tests and browser walks isolate data, e.g. ?tenant=test-<uuid>>`
- **Programmatic auth / persona kit:** `<helper path & API for creating isolated authenticated browser contexts without driving UI login forms>`
- **Reusable async-first surface modules:** `<page/surface helper modules using role/label/text locators and web-first assertions with zero sleeps>`
- **Programmatic local server:** `<how tests/agents start an ephemeral local server on port 0 with in-memory/PGlite state>`
- **Production verification:** `<live prod URL, disposable tenant convention, and mandatory cleanup command>`
- **Direct Effect module entry points:** `<key workspace packages and test layers for agents and scripts>`

### First product workflow

1. `<Open isolated client(s) against a disposable tenant/workspace>`
2. `<Exercise the primary user-facing flow with realistic inputs different from any demo>`
3. `<Verify persistence across reload/reconnect, error/offline recovery, and zero cross-tenant leakage>`

Keep a preview available when requested. Otherwise release only resources you created. Never commit session tokens, recordings with private data or generated state.
