# Choose by situation

Use this guide only after defining the product. Run `bun run profiles` for the short list or `bun run profiles --profile web,api,shared` to print candidate libraries and proofs. Evaluate each option against the new product requirements. No vendor credentials or installations are required to plan.

**Default tooling** — Bun, strict TypeScript, Effect, bun:test, effect/testing, @effect/tsgo, type-aware Oxlint, Oxfmt, Knip and ast-grep. Use one lockfile per independent installation. Keep a single package until a second runtime or deployable creates a real boundary.

## User surfaces

| If the product needs… | Start with | Change course when… |
| --- | --- | --- |
| Content, SEO or a public companion site | Astro and static HTML, React islands for active tools | Most navigation depends on signed-in client state. Use Vite + React or a full-stack router. |
| Interactive web screens | React + Vite, CSS variables, Lucide, Base UI or shadcn components | Add TanStack Router for typed navigation, Query for server cache and Table for interactive grids. Each solves a different problem. |
| Dense datasets | TanStack Table with server filtering and pagination | Profile rendering first. Add TanStack Virtual when visible rows dominate layout cost. |
| Rich documents | Tiptap or ProseMirror | Add Yjs if two people must edit the same content concurrently. |
| Native desktop integration | Electron with electron-vite and TypeScript for main, preload and renderer | Keep web-only projects free of desktop dependencies. |
| Native mobile | Expo + React Native, secure storage for credentials | Prefer responsive web if browser capabilities cover the full flow. |
| Voice and video | LiveKit client and server SDKs | Compare managed media cost against operating your own infrastructure at measured usage. |

### Desktop apps

Use Electron's [process model](https://www.electronjs.org/docs/latest/tutorial/process-model). Keep privileged operations in the main process. Expose narrow, typed actions through an isolated preload bridge. Validate IPC senders and decode payloads with Effect Schema at the receiving boundary. Keep the renderer sandboxed with Node integration disabled. Follow the [Electron security guide](https://www.electronjs.org/docs/latest/tutorial/security).

Use Bun for development tooling. The packaged app uses Electron's embedded runtimes. Check native module compatibility against the packaged build. Keep authored logic in TypeScript with Effect.

## Data, synchronization and infrastructure

| Situation | Pick | Reason or constraint |
| --- | --- | --- |
| Small local utility | Bun APIs and bun:sqlite in a Bun process | SQL transactions and backups without a network service. Use a runtime-compatible driver in Electron. |
| Relational app on Workers | D1 with SQL migrations, optionally Drizzle | Choose Postgres with Hyperdrive when cross-entity transactions, extensions or existing systems demand it. |
| Ordered shared resource | On Workers, consider a SQLite Durable Object per collaboration boundary plus hibernating WebSockets | Co-locate writes with the owner. Define how a hot resource splits. |
| Offline-first data | Local SQLite with an outbox for simple edits. Evaluate PowerSync or Electric for broad replication | Verify conflict rules, revocation and sync scope before committing. |
| Blobs, exports, media | R2 plus authorized metadata in the system of record | Keep large payloads out of application rows. Treat signed URLs as temporary capabilities. |
| Async delivery | Cloudflare Queues for retries, Workflows for durable multistep progress | Small synchronous actions can stay in a request. Consumers must tolerate duplicates. |
| Identity | Better Auth or a managed identity service | Verify session revocation, tenant membership and account recovery before private data. |
| Infrastructure | Alchemy for typed resources and stage separation. Wrangler for Worker development and dry runs | Evaluate alternatives when the product needs unsupported resources. |
| Reliability | Structured events and correlation IDs. OpenTelemetry for distributed traces, Sentry for client errors | Scrub secrets and private data before export. |
| Billing | Hosted Stripe Checkout and verified, deduplicated webhooks | Consider a merchant of record when tax operations dominate. |

## AI and compute

| Situation | Pick | Proof |
| --- | --- | --- |
| Single classification, extraction or completion | Gateway HTTP API plus Effect Schema for output | Malformed output fails safely. A single request needs no autonomous agent. |
| Sessions, tools and delegation | Evaluate OpenCode with Effect. Verify runtime support for the tools the workflow needs | Restore a session, isolate tenants, deny unauthorized tools and test interrupted calls. |
| Model choice | Cloudflare AI Gateway for Workers AI or Vercel AI Gateway for multi-provider routing | Verify the provider-specific ID in the current catalog. Compare candidate models on the same representative tasks. |
| Isolated file workspace | Cloudflare Computer for file-oriented work, Dynamic Workers for isolated TypeScript bundles | Verify restore, permissions and cleanup. Confirm the execution capabilities the task requires. |
| Native dependencies, browsers or full Linux | Compare Cloudflare Containers, Blaxel, E2B and Vercel Sandbox | Measure cold start, resume, network controls, idle cost and cleanup using the same task. |
| Hosting generated apps | Static assets on R2 or platform assets, a Worker for routing, separate compute for dynamic workloads | Stop the builder and verify the published app still serves requests. |

## Verification profiles

Start with `bun test` and the services in `effect/testing`. For example, capture CLI output with TestConsole or advance scheduled work with TestClock. The `unused` and `structural` profiles describe built-in checks. Other verification profiles are optional.

| Situation | Profile |
| --- | --- |
| Generated input sequences | `property` |
| Whole browser workflows | `browser` |
| DOM logic without layout | `dom` |
| Real browser components | `component` |
| Reusable integrated journeys | `scenarios`, `mobile-e2e` |
| Unused code or recurring syntax mistakes | `unused`, `structural` |
| Effect tests inside an existing Vitest suite | `effect-vitest` |
| Microbenchmarks | `bench` |

Run `bun run profiles --profile property,browser` to see packages and verification ideas. Versions in [the catalog](../profiles.json) reflect the last registry check. Confirm current releases and peer requirements before installing, especially for paired Vitest packages. When upgrading TypeScript, Oxlint or oxlint-tsgolint, check [Effect compiler compatibility](https://github.com/Effect-TS/tsgo#supported-package-versions).

## Combinations

- A landing page starts with `site`. Add a server only for the first action that needs one.
- A shared planning tool starts with `web,api,shared`. Add `agent` if a reusable session or tool call is central.
- A desktop records app starts with `desktop`. Add `files` for remote uploads. Use synthetic records to test reopening an edit.
- A background worker can use `api,compute` without a client.

Inspect the latest compatible releases and their upstream docs before installing. Document a surprising tradeoff near its owner. A library appearing here is an evaluation candidate.
