---
name: audit-types
description: "Audit a codebase or diff for weak types, optional/fallback smells, primitive obsession, and ad-hoc checks—refactoring toward Effect Schema parsing, branded types, discriminated unions, and exhaustive pattern matching."
---

# Audit types and state modeling

Strong types are the backbone of correctness: parse untrusted data once at the seam into precise domain types, make illegal states unrepresentable with discriminated unions, and force compile-time exhaustiveness everywhere those states are handled.

## Core smells to hunt for

1. **Hand-written data shapes & boundary casts (Validate instead of Parse)**
   - Smell: `type Foo = { id: string; ... }`, `interface Bar { ... }`, `res.json() as Foo`, `row.status as Status`, or hand-rolled `if (typeof x.id === "string")` validators.
   - Fix: Define one `effect/Schema` (`Schema.Struct`, `Schema.TaggedStruct`, `Schema.Literals`, or Drizzle-derived schema), derive the TypeScript type via `typeof Foo.Type` or `typeof table.$inferSelect`, and decode once at the seam (`Schema.decodeUnknownEffect` at fail-fast boundaries so parse error causes are preserved; `Schema.decodeUnknownOption` / `Schema.is` only when absence is non-fatal).
2. **Bags of optional/nullable fields instead of discriminated unions**
   - Smell: `{ loading?: boolean; error?: string | null; data?: T | null }`, `{ pendingQuestion: string | null; status: "running" | "waiting" | "completed" }` where fields are only valid in one state.
   - Fix: Model states as a discriminated union (`Schema.Union([Schema.TaggedStruct("Running", ...), Schema.TaggedStruct("Waiting", { question: Schema.String, ... }), Schema.TaggedStruct("Completed", { summary: Schema.String, ... })])` or `Data.TaggedEnum`). Every state carries *only* the fields valid in that state.
3. **Fallback & optionality masks (`??`, `||`, `?.` chains)**
   - Smell: `user?.name ?? "Unknown"`, `config.port ?? 3000`, `row?.value || ""`, `Config.option` / `Config.withDefault` hiding missing invariants or unparsed input.
   - Fix: Parse/require the invariant at the boundary and fail fast with a typed `Schema.TaggedError` (or `Option.Option` when absence is genuinely meaningful), so internal logic receives a non-null, valid value without defensive fallbacks.
4. **Chained ternaries & manual tag checks instead of exhaustive matching**
   - Smell: Nested `a ? b : c ? d : e`, `x._tag === "Foo"`, or `switch` statements with a `default:` branch that silently swallows newly added variants.
   - Fix: Use Effect's exhaustive matchers — `Match.valueTags(value, { ... })`, `Match.value(x).pipe(Match.when(...), Match.exhaustive)`, and `Effect.catchTags({ ... })` — so adding a new union member or `Schema.TaggedError` produces an immediate compile error everywhere it must be handled.
5. **Primitive obsession on IDs, tenants, money, and bounded strings**
   - Smell: Functions taking `(tenantId: string, resourceId: string, itemId: string)` where arguments can be silently swapped, or floats used for money/credits.
   - Fix: Use `Schema.brand(...)` / refined Effect Schemas (`TenantId`, `SafeUrl`, `NormalizedCoord`, integer minor/micro-units) at boundaries so distinct concepts cannot be mixed up.
6. **Untyped or swallowed error channels**
   - Smell: `Effect<A, unknown>`, `Effect<A, Error>`, or bare `Effect.ignore` hiding real failures.
   - Fix: Model every recoverable failure as a `Schema.TaggedError` and map it exhaustively at the boundary (`Match.valueTags` / `Effect.catchTags`); if an error is intentionally non-fatal, log it first with `Effect.tapError(Effect.logError)`.

## Audit workflow

1. **Scan the target scope** for:
   - Hand-written `type`/`interface` data shapes and `as` casts
   - Optional (`?:`) or nullable (`| null`) fields that only exist in specific states
   - `??` / `||` fallbacks, chained ternaries, and `default:` branches in `switch`
   - `unknown` / `Error` in Effect error channels and bare `Effect.ignore`
2. **Prioritize by blast radius:** Start at external seams (HTTP, WebSocket, DB rows, IPC, env config) and core state machines (auth, billing, multi-tenancy, realtime, agents).
3. **Apply `audit-safeguard` before adding rules:** Refactor the weak types directly; only add a new lint rule if the smell is recurring and mechanically checkable without false-positive footguns.
4. **Verify and report deferred refactors:** Run typecheck (`effect-tsgo`), lint, unit/property tests, and prove with a negative check (e.g., adding a union variant or removing a case) that exhaustiveness fails at compile time. Explicitly list any structural smells you chose to defer (and why) instead of silently skipping them.
