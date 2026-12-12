# Choose by situation

Use this guide only after defining the product. Run `bun run profiles` for the short list or `bun run profiles --profile web,api,shared` to print candidate libraries and proofs. Evaluate each option against the new product requirements. No vendor credentials or installations are required to plan.

**Default tooling** — Bun, TypeScript for application code, bun:test, Oxlint and Oxfmt. Add Playwright for browser workflows. Enforce anti-slop and test-hygiene rules in Oxlint rather than prose—for example, [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) for TypeScript and Effect, plus rules banning sleeps, polling loops, wall-clock checks, `mock.module` and unreasoned suppressions in tests. Use one lockfile. Keep a single package until a second runtime or deployable creates a real boundary.

## User surfaces

| If the product needs… | Start with | Change course when… |
| --- | --- | --- |
| Content, SEO or a public companion site | Astro and static HTML, React islands for active tools | Most navigation depends on signed-in client state. Use Vite + React or a full-stack router. |
| Interactive web screens | React + Vite, CSS variables, Lucide, Base UI or shadcn components | Add TanStack Router for typed navigation, Query for server cache and Table for interactive grids. Each solves a different problem. |
| Dense datasets | TanStack Table with server filtering and pagination | Profile rendering first. Add TanStack Virtual when visible rows dominate layout cost. |
| Rich documents | Tiptap or ProseMirror | Add Yjs if two people must edit the same content concurrently. |
| Native desktop integration | Electron for Chromium and Node tooling, Tauri for small bundles with a Rust host | Use a web app when file access and OS integration are unnecessary. |
| Native mobile | Expo + React Native, secure storage for credentials | Prefer responsive web if browser capabilities cover the full flow. |
| Voice and video | LiveKit client and server SDKs | Compare managed media cost against operating your own infrastructure at measured usage. |

## Data, synchronization and infrastructure

| Situation | Pick | Reason or constraint |
| --- | --- | --- |
| Small local utility | Bun APIs and bun:sqlite in a Bun process | SQL transactions and backups without a network service. Use a runtime-compatible driver in Electron. |
| Relational app on Workers | D1 with SQL migrations, optionally Drizzle | Choose Postgres with Hyperdrive when cross-entity transactions, extensions or existing systems demand it. |
| Ordered shared resource | SQLite Durable Object per room, document or tenant plus hibernating WebSockets | Co-locate writes with the owner. Define how a hot resource splits. |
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
| Sessions, tools and delegation | OpenCode Effect SDK. Workerd adapter on Workers, trusted local CLI for developer tasks | Restore a session, isolate tenants, deny unauthorized tools and test interrupted calls. |
| Model choice | Cloudflare AI Gateway for Workers AI or Vercel AI Gateway for multi-provider routing | Verify the provider-specific ID in the current catalog. Compare DeepSeek Flash against another model on the same private evaluation set. |
| Isolated file workspace | Cloudflare Computer for file-oriented work, Dynamic Workers for constrained JS | Verify restore, permissions and cleanup. Confirm the execution capabilities the task requires. |
| Native dependencies, browsers or full Linux | Compare Cloudflare Containers, Blaxel, E2B and Vercel Sandbox | Measure cold start, resume, network controls, idle cost and cleanup using the same task. |
| Hosting generated apps | Static assets on R2 or platform assets, a Worker for routing, separate compute for dynamic workloads | Stop the builder and verify the published app still serves requests. |

## Combinations

- A landing page starts with `site`. Add a server only for the first action that needs one.
- A shared planning tool starts with `web,api,shared`. Add `agent` if a reusable session or tool call is central.
- A desktop records app starts with `desktop,files`. Use synthetic records to test reopening an edit.
- A background worker can use `api,compute` without a client.

Inspect the latest compatible releases and their upstream docs before installing. Keep a short decision beside the code with the alternative, measured tradeoff and reason to reconsider. A library appearing here is an evaluation candidate.
