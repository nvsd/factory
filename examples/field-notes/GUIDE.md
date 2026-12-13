# Field Notes — Golden Example

`examples/field-notes` is Factory's end-to-end reference workspace. It exercises every layer of [Factory's base stack](../../docs/stack.md) in one cohesive multi-surface product (shared Effect contracts, Postgres/PGlite + Drizzle + OpenAuth + `effect/rpc` + `effect/http-api` + Cloudflare Worker server, instant local-first React + TanStack DB/Router/Query/Pacer web app, sandboxed Electron desktop app, Effect-native Alchemy v2 cloud infrastructure, and runtime-scoped Sentry + PostHog + OpenTelemetry observability).

## Workspace layout

| Package | Role | Key libraries exercised |
| --- | --- | --- |
| `packages/contracts` | Single source of truth for schemas, tagged errors, RPC, HTTP API, and Electron IPC | `effect/Schema` (`Schema.TaggedError`, `Schema.Finite`), `effect/rpc`, `effect/http-api` |
| `packages/observability` | Runtime-scoped telemetry (`.`, `./web`, `./server`, `./desktop`) with PII scrubbing | `effect/observability/OtlpTracer`, `@effect/opentelemetry/OtelTracer`, `@sentry/{react,cloudflare,electron}`, `posthog-js`, `posthog-node` |
| `apps/server` | Auth, notes store, RPC/HTTP handlers, Cloudflare Worker entry | `@openauthjs/openauth` + Drizzle Postgres (`user`/`account`), PBKDF2-SHA256, `drizzle-orm`, `@electric-sql/pglite`, `@cloudflare/workers-types`, `fast-check` |
| `apps/web` | Instant, spinner-free notes workspace | React 19 + React Compiler (`@rolldown/plugin-babel`), Vite 8, Tailwind v4, Base UI, Lucide, TanStack Router, TanStack DB (`@tanstack/react-db`, `@tanstack/query-db-collection`), TanStack Query (search fallback), TanStack Pacer, LegendList, Tiptap v3, `@dnd-kit/core`, `tinybench` |
| `apps/desktop` | Sandboxed desktop shell with strict IPC boundary | Electron, `electron-vite`, `electron-store`, `@napi-rs/keyring`, Effect Schema IPC validation + sender-origin check |
| `infra/cloud` | Stage-branched cloud topology (`prod` vs preview branches) | Effect-native Alchemy v2 (`alchemy`, `RemovalPolicy.retain`), `@alchemy.run/{cloudflare,planetscale,drizzle}` |
| `eval` | Repeatable evaluation harness and checked-in baseline | `eval/scorecard.schema.ts`, `eval/mutations.ts`, `eval/evaluate.ts`, `eval/baseline.json` |

## Commands

Run inside `examples/field-notes`:

```sh
bun install --frozen-lockfile --ignore-scripts
bun run check       # typecheck, Oxlint (297 rules), ast-grep, Oxfmt, Knip, Vitest, web + desktop builds
bun run evaluate    # full 4-layer automated evaluation + 8 pattern-verified mutation probes + baseline comparison
```

Useful flags for `bun run evaluate`:

- `--skip-mutations` — fast local check of integrity, integration, bundle size, and optimistic latency (~4s).
- `--json` — emit the typed `EvaluationScorecard` and failure list as JSON.
- `--update-baseline` — refresh `eval/baseline.json` after an intentional dependency or architecture change.

See [docs/evaluation.md](../../docs/evaluation.md) for the full 5-layer evaluation methodology and how to evaluate Factory changes against this example.
