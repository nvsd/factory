# Codebase Architecture

Standardized single-owner Bun monorepo layout (`apps/*`, `packages/*`, `infra/*`, `scripts/*`). Keep boundaries mechanically enforced via `.oxlintrc.json` (`no-restricted-imports`), TypeScript project checks, and an edge-bundle verification script.

## Dependency Flow

```
apps/web      (React + TanStack Router/DB) ─┐
apps/desktop  (Electron shell)             ─┼─▶ packages/contracts
apps/server   (Worker/DO + Bun dev server) ─┼─▶ packages/contracts, packages/db (/edge in Worker), packages/rebac, packages/observability
                                            │
packages/db   ──────────────────────────────┴─▶ packages/contracts (sole owner of Drizzle, Postgres/PGlite, AuthUserStore)
```

## Top-Level Layout

| Folder | Owns | Boundary |
| --- | --- | --- |
| `packages/` | Shared, independently testable Effect libraries | Zero app UI or host glue. |
| `apps/` | Runnable surfaces (`web`, `server`, `desktop`) | Compose `packages/*`; never import another app. |
| `infra/` | Alchemy v2 IaC (`infra/cloud/alchemy.run.ts`) & SQL migrations | One owner per cloud resource; local checks never deploy. |
| `scripts/` | Verification, architecture DAG, mutation probes, local debug CLIs | Dev/CI only; never imported by `apps/` or `packages/`. |
| `.agents/skills/` | Standardized agent skills (`test-*`, `audit-*`, `debug-*`, `ui-*`) | Indexed in [AGENTS.md](../AGENTS.md). |
| `docs/` | Cross-cutting guides ([stack.md](stack.md), [auth.md](auth.md), [testing.md](testing.md), [design.md](design.md)) | Scoped constraints live in local `AGENTS.md` beside code. |

## Shared Packages (`packages/`)

- **`packages/contracts/src/`** — Pure `effect/Schema` wire contracts, domain types, `effect/http-api` definitions (`api.ts`), and `Schema.TaggedError`s. Depends only on `effect`.
- **`packages/db/src/`** — Sole owner of Drizzle (`schema.ts`), PGlite local/test layer (`store.ts`), and domain repositories in `packages/db/src/repos/` (`auth.ts`, `authPg.ts`, `<domain>.ts`, `<domain>Pg.ts`).
  - Export `<scope>/db/edge` (`edge.ts`) for `workerd` and `<scope>/db` (`index.ts`) for local/tests so PGlite never enters the edge bundle.
  - Ban `drizzle-orm`, `pg`, `@effect/sql-pg`, and `@electric-sql/pglite` outside `packages/db`.
- **`packages/rebac/src/`** — Relationship-based access control (`Context.Service` with `openRebacLayer` default and `tupleRebacLayer` for policy tests).
- **`packages/observability/src/`** — Effect OTLP logger/tracer (`effect/observability`) and redacted local NDJSON log formatter (`workerd`-safe).
- **`packages/oxlint-plugin/`** — Custom `factory/*` Oxlint rules + `plugin.test.ts`.

## Applications (`apps/`)

- **`apps/server/src/`** — Backend domains, realtime hub, and host runtimes:
  - `domains/` — Pure Effect domain services (`auth.ts`, `authIssuer.ts`, `<domain>.ts`) with co-located `*.test.ts`.
  - `realtime/` — Stateful per-tenant realtime hub slices (`room.ts`, presence, follow, spatial, voice, types).
  - `runtime/` — Single `HttpApiBuilder` web handler (`httpApi.ts`), dedicated OpenAuth Worker (`authWorker.ts`), Cloudflare Worker + Durable Object (`worker.ts`, imports `/edge` only), and Bun local dev/test server (`local.ts`).
  - `index.ts` — Public workspace barrel.
- **`apps/web/src/`** — Feature-sliced React + TanStack Router/DB client:
  - `features/<domain>/` — UI components for each product area.
  - `components/` — Shared, domain-agnostic UI primitives.
  - `state/` — Pure reducers & TanStack DB collections (`storage.ts`, `outbox.ts`, `realtime.ts`, `commands.ts`, `session.ts`).
  - `apps/web/test/` — Parallel OpenAuth + Playwright test kit (`test/kit/`) and E2E specs (`test/e2e/`).
- **`apps/desktop/src/`** — Electron shell split strictly by process boundary (`main/`, `preload/`, `renderer/`).

## Where Tests Live

- **Unit, oracle, RLS, and tear/recovery tests:** Co-located beside the module (`foo.ts` → `foo.test.ts`).
- **Playwright E2E specs & reusable surface/persona kits:** `apps/web/test/`.
- **Mutation probes (100% kill rate):** `scripts/verify-mutations.ts`.
