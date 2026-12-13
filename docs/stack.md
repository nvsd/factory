# Base stack

Factory uses one opinionated base stack on **Bun and Bun workspaces** (`apps/*`, `packages/*`, `infra/*`) with shared versions pinned in root `package.json` (`workspaces.catalog`). Pull directly from the base stack instead of picking profiles. Reference shared packages with `"catalog:"` and remove anything the product never needs.

## Runtime, workspaces and tooling

- **Runtime & workspaces** — Bun (`bun@1.4.5`), Bun workspaces, one root `bun.lock`, strict TypeScript 7, Effect 4 (`effect` including built-in `effect/Schema`, `effect/rpc` and `effect/http-api`, plus `@effect/platform-bun`, `@effect/platform-node`, `@effect/sql-pg`, `@effect/sql-sqlite-bun`, `@effect/sql-sqlite-do`, `@effect/opentelemetry`).
- **Checks built in** — `@effect/tsgo` (Effect-aware typecheck), type-aware Oxlint (`effecttsgo`, React, Unicorn, and custom rules in [packages/oxlint-plugin](../packages/oxlint-plugin/index.ts)), Oxfmt, Knip, `ast-grep`, `vitest` + `@effect/vitest`, and `effect/testing` (`TestClock`, `TestConsole`).
- **Additional testing when needed** — `@vitest/browser-playwright` and `@playwright/test` for real browser component and workflow tests, `@electric-sql/pglite` for offline Postgres tests without Docker, `@alchemy.run/test` for IaC tests, `fast-check` for property/sequence tests, and `tinybench` for repeatable microbenchmarks.
- **Upgrades** — When upgrading TypeScript, Oxlint or `oxlint-tsgolint`, check [Effect compiler compatibility](https://github.com/Effect-TS/tsgo#supported-package-versions).

## Web and UI (`apps/web`)

| Need | Base library | Notes |
| --- | --- | --- |
| Framework & build | `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `@rolldown/plugin-babel`, `@babel/core`, `babel-plugin-react-compiler` | Wire `reactCompilerPreset()` through `@rolldown/plugin-babel` in Vite 8 so React Compiler handles memoization (`factory/no-manual-memo` and `factory/no-unreasoned-state-sync` enforce this). |
| Styling & primitives | `tailwindcss` v4 (`@tailwindcss/vite`), `@base-ui/react`, `lucide-react` | Accessible primitives first; no native `title` tooltips (`factory/no-native-title-tooltip`). |
| Routing & client data | `@tanstack/react-router`, `@tanstack/react-db` (`@tanstack/db`, `@tanstack/query-db-collection`), `@tanstack/react-query` | Default to TanStack Router + TanStack DB for normalized collections, live queries, local drafts/prefs and instant optimistic mutations so the UI avoids loading indicators. Use TanStack Query where collection modeling does not fit (one-off RPCs, unnormalized search, server-paginated reports). |
| Local UI state | React state + TanStack Router search params | Keep filters/tabs/drawers in typed Router search params and ephemeral state in plain React state (memoized by React Compiler) or `useSyncExternalStore`. No Zustand or extra client state store; derive in render instead of synchronizing with `useEffect`. |
| Lists, pacing & interaction | `@legendapp/list`, `@tanstack/react-pacer`, `@dnd-kit/core` | Virtualize large lists early; keep animations off continuous repaints. |
| Rich editing | `@tiptap/core`, `@tiptap/react`, `@tiptap/starter-kit` | Add Yjs only when two people edit the same document concurrently. |
| Terminals, diffs & file search | `libghostty-wasm`, `node-pty`, `@pierre/diffs`, `@pierre/trees`, `@ff-labs/fff-bun` | Pull in when building developer tools, editors or code views. |
| Public marketing / content site | Astro | Static HTML with React islands only where interaction earns client JS. |

## Desktop (`apps/desktop`)

- **Shell & packaging** — `electron`, `electron-vite`, `electron-builder`, `electron-updater`, `electron-store`, `@napi-rs/keyring`.
- **Process boundary** — Follow Electron's [process model](https://www.electronjs.org/docs/latest/tutorial/process-model) and [security guide](https://www.electronjs.org/docs/latest/tutorial/security). Keep privileged operations in main, keep the renderer sandboxed with Node integration disabled, expose narrow typed actions through `contextBridge`, and validate IPC senders and payloads with Effect Schema in main.
- **Runtime note** — Use Bun for development tooling and workspace management; the packaged desktop app runs on Electron's embedded runtimes, so verify native modules (`node-pty`, `@napi-rs/keyring`) against the packaged build.

Mobile is intentionally left out of the base stack for now; prefer responsive web unless a product explicitly requires native mobile.

## Backend, auth, data and infrastructure (`apps/server`, `packages/*`, `infra/*`)

Default to **Cloudflare** wherever a Cloudflare primitive fits. Use **Alchemy v2** (`infra/<service>/alchemy.run.ts`) as Effect-native IaC with `Cloudflare.state()` to provision Cloudflare, PlanetScale and Drizzle migrations together across stages, and use the **`cf` CLI** (`cf`, invoked on Node via `bunx cf ...` without `--bun`) for direct Cloudflare dev, inspection and operations—**never `wrangler`**.

| Situation | Base choice | Notes |
| --- | --- | --- |
| API, RPC & wire contracts | **`effect/rpc`**, **`effect/http-api`**, **`effect/Schema`** | Buy into Effect 4 end-to-end (no oRPC). Use `effect/rpc` for typed app RPC and streaming, and `effect/http-api` for REST, webhooks and OpenAPI—keeping typed errors, `Layer` DI and OpenTelemetry spans intact. |
| IaC & stage deploys | **Alchemy v2** (`alchemy`, `@alchemy.run/cloudflare`, `@alchemy.run/planetscale`, `@alchemy.run/drizzle`, `@distilled.cloud/cloudflare`) + **`cf` CLI** | Define stacks in `infra/<service>/alchemy.run.ts` using `Alchemy.Stack`, `Cloudflare.state()`, `RemovalPolicy.retain()` on production databases, and `Cloudflare.OriginPostQuantumEncryption` (`value: "preferred"`) with required `Config.NonEmptyString("CLOUDFLARE_ZONE_ID")` (Cloudflare edge also enables TLS 1.3 + `X25519MLKEM768` by default). Name every deployed resource descriptively by service, purpose and environment (e.g., `app-api-prod`, `app-attachments-staging`)—never bake conversation context, session names or ephemeral task labels into infrastructure names. Never use `wrangler`. |
| Relational cloud database | **PlanetScale** (Postgres) via **Cloudflare Hyperdrive** + `drizzle-orm/effect-postgres` + `@effect/sql-pg` (`pg` for migrations) | Provision prod DB, per-stage preview branches, runtime roles, Drizzle migrations and Hyperdrive bindings together in Alchemy; set `caching: { disabled: true }` on Hyperdrive for transactional/financial reads. Type shared PGlite / `pg` Drizzle handles as `PgAsyncDatabase<PgQueryResultHKT>` (no `as never`), and test Postgres queries locally with `@electric-sql/pglite`. |
| Identity & sessions | **OpenAuth** (`@openauthjs/openauth`) on dedicated `<app>-auth-<env>` Worker + Cloudflare KV | Self-hosted, \$0-forever OAuth 2.0 / PKCE issuer mirroring [OpenCode's OpenAuth implementation](https://github.com/anomalyco/opencode) (`packages/console/function/src/auth.ts` + `infra/console.ts`). Default providers: **Google**, **email/password**, and **email code (OTP)** via `AuthUserStore` (`drizzle-orm/effect-postgres`)—no Clerk, no Better Auth. See [docs/auth.md](auth.md). |
| Local & embedded storage | `bun:sqlite` or `@effect/sql-sqlite-bun` + `drizzle-orm` / `drizzle-kit` | SQL transactions and backups without a network service (CLI / desktop local state). |
| Ordered shared resource | **Cloudflare SQLite Durable Objects** (`@effect/sql-sqlite-do`) + hibernating WebSockets | Co-locate writes with the owner. Define how a hot resource splits. |
| Blobs, exports & async work | **Cloudflare R2**, **Queues**, **Workflows** | Keep large payloads out of rows; consumers must tolerate duplicates. |
| Feature flags & analytics | **Cloudflare Flagship**, **PostHog** (`posthog-js`, `posthog-node`) | Use Flagship for runtime flags; use PostHog for product analytics, funnels and session replay. Scrub PII before export. |
| Errors, logs & traces | **Sentry** (`@sentry/react`, `@sentry/electron`, `@sentry/cloudflare`), **Cloudflare Workers Observability** (Logs, Traces, Analytics Engine), `@effect/opentelemetry` | Wire Sentry + Cloudflare Observability by default across web, desktop and Workers; export Effect spans via OpenTelemetry and scrub secrets/PII before export. |
| Billing | Hosted Stripe Checkout + verified, deduplicated webhooks | Reconcile provider events against the ledger. |
| AI & agents | Effect Schema over **Cloudflare AI Gateway**; OpenCode Effect SDK for persistent sessions/tools | Isolate tenants, deny unauthorized tools and test interrupted calls. |
| Realtime audio / video | LiveKit client and server SDKs | Mint short-lived room grants on a trusted server. |
