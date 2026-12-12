# Evaluating Changes Against the Golden Example

Factory changes — dependency upgrades, Oxlint or `ast-grep` rule updates, Effect/TanStack/Alchemy bumps, or agent guidance revisions — must prove they still produce a fast, safe, cohesive product. [Field Notes](../examples/field-notes/GUIDE.md) (`examples/field-notes`) is the golden example that exercises the whole stack, and `bun run evaluate` grades changes against a checked-in scorecard (`examples/field-notes/eval/baseline.json`).

## Why a layered evaluation

Single-signal checks miss real failures:

- Typecheck alone does not prove runtime compatibility between pre-release packages (for example, Drizzle 1.0 RC with Better Auth, or TanStack DB 1.0 RC with TanStack Query).
- Passing unit tests alone does not prove Factory's static guardrails still catch forbidden patterns (floating `Effect`, unreasoned `useEffect`, test sleeps, double type assertions) or security regressions (auth bypass, stale-revision overwrite, PII leakage, untrusted IPC origin).
- Build success alone does not verify the instant, spinner-free UX contract or catch accidental bundle regressions (for example, importing a server/desktop SDK into the browser bundle).

## The five evaluation layers

Layers 1–4 run automatically on every push and pull request in `.github/workflows/verify.yml` via `cd examples/field-notes && bun run evaluate` (~10s warm). Layer 5 runs manually when changing agent guidance.

### Layer 1: Stack & static integrity

Verifies that Factory's catalog, lockfile, type system, lint rules, and bundlers agree:

- **Catalog drift** — every version in `examples/field-notes/package.json` `workspaces.catalog` and `overrides` matches root `package.json`. Zero drift allowed.
- **Lockfile deduplication** — `examples/field-notes/bun.lock` resolves at most one version of watched runtime-identity packages (`effect`, `drizzle-orm`).
- **Type safety** — `effect-tsgo tsc --noEmit` passes with zero errors and zero warnings across all 6 workspace packages and `eval/`.
- **Lint & formatting** — root `.oxlintrc.json` (297 rules including `packages/oxlint-plugin`), `sgconfig.yml` (`ast-grep`), and `oxfmt --check` pass with zero warnings.
- **Production builds** — Vite 8 (with `@rolldown/plugin-babel` React Compiler and Tailwind v4) builds `apps/web`, and `electron-vite` builds `apps/desktop` main, preload, and renderer targets.

### Layer 2: Cross-stack integration & invariants

Runs Vitest (`@effect/vitest`) across real local boundaries without mocks where real engines exist locally:

- **Auth + Postgres + RPC** — `apps/server/src/server.test.ts` boots PGlite with Drizzle Postgres schema, signs up two real Better Auth users, enforces unauthorized rejection, verifies tenant isolation over `effect/rpc` (`RpcTest`), tests idempotent operation replay, optimistic revision conflicts, and reverse states (archive → restore), and runs a `fast-check` property test asserting monotonic revisions under arbitrary duplicate/edit/archive sequences.
- **Local-first optimistic UX & rollback** — `apps/web/src/db/notesCollection.test.ts` exercises TanStack DB `createCollection` + `queryCollectionOptions`, proving optimistic insert/archive/restore appear synchronously before persistence settles and roll back cleanly on server rejection.
- **Desktop IPC boundary** — `apps/desktop/src/main/ipc.test.ts` verifies untrusted sender origins and malformed Effect Schema payloads are rejected before mutating desktop preferences or keychain tokens.
- **Cloud IaC topology** — `infra/cloud/alchemy.test.ts` validates the Effect-native Alchemy v2 stack (`Cloudflare.state()`, `RemovalPolicy.retain()`, and `prod` vs preview branch stage logic).
- **Observability privacy** — `packages/observability/src/index.test.ts` verifies recursive redaction of secrets and inline email addresses before Sentry/PostHog export.

### Layer 3: Negative / mutation probes (guardrail efficacy)

`examples/field-notes/eval/mutations.ts` copies the golden example into isolated temporary sandboxes (leaving the working tree untouched), injects 8 realistic defects, and asserts that the expected Factory gate fails (`killed === 8/8`):

| Probe ID | Injected defect | Expected gate |
| --- | --- | --- |
| `floating-effect` | Discarded `Effect.succeed(...)` in `apps/server/src/notes.ts` | `typecheck` (`effect-tsgo`) |
| `unreasoned-use-effect` | Bare `useEffect` without a `// useEffect:` rationale in `apps/web/src/App.tsx` | `lint:types` (`factory/no-unreasoned-use-effect`) |
| `test-sleep` | `Bun.sleep(...)` inside `apps/desktop/src/main/ipc.test.ts` | `lint:types` (`factory/no-test-sleep`) |
| `double-assertion` | `as unknown as string` cast in `apps/desktop/src/main/ipc.ts` | `lint:patterns` (`ast-grep`) |
| `auth-bypass` | Removed actor guard in `apps/server/src/rpc.ts` | `test` (`server.test.ts`) |
| `conflict-bypass` | Disabled revision conflict check in `apps/server/src/notes.ts` | `test` (`server.test.ts`) |
| `pii-leak` | Disabled sensitive key scrubbing in `packages/observability/src/index.ts` | `test` (`index.test.ts`) |
| `desktop-ipc-origin-bypass` | Always-true sender origin check in `apps/desktop/src/main/ipc.ts` | `test` (`ipc.test.ts`) |

If a probe survives, a Factory rule, config, or test stopped protecting what it claims to protect.

### Layer 4: Instant-UX & bundle budgets

Measured on every evaluation run and compared against `examples/field-notes/eval/baseline.json`:

- **Instant local mutations** — `apps/web/src/db/benchmark.ts` (using `tinybench` + 100 timed optimistic insert/update cycles) verifies local optimistic visibility p95 stays at or below **5 ms** (typical baseline: < 0.1 ms).
- **Bundle regression guard** — gzipped web JS + CSS bytes (`apps/web/dist/assets/*`) must not grow by more than **15%** over `eval/baseline.json` without an intentional baseline refresh.

### Layer 5: Held-out agentic evaluation (guidance changes)

Automated layers test the *stack and guardrails*; they do not measure whether edits to `AGENTS.md`, `PRINCIPLES.md`, or `.agents/skills/` improve agent behavior on unfamiliar tasks. When changing agent guidance, pair `bun run evaluate` with the blind, held-out comparison protocol in [docs/experiments.md](experiments.md) using fresh tasks outside `examples/field-notes`.

## Running and updating the baseline

```sh
# After changing root package.json catalog, lint rules, or docs:
cd examples/field-notes
bun install --frozen-lockfile --ignore-scripts
bun run evaluate

# After an intentional upgrade that shifts bundle size or probe inventory:
bun run evaluate -- --update-baseline
```

When updating a catalog version in root `package.json`, update the matching entry in `examples/field-notes/package.json`, run `bun install --ignore-scripts` inside `examples/field-notes` to refresh its lockfile, and verify `bun run evaluate` passes before committing.
