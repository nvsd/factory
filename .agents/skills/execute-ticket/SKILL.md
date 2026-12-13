---
name: execute-ticket
description: "Deliver a ticket end-to-end from outcome clarification through schemas, implementation, oracle/recovery/E2E verification, mutation probes, live infra checks, and architectural guardrails."
---

# Execute a ticket end-to-end

Carry every ticket through all seven phases in order. Do not stop at an intermediate passing unit test or mocked boundary.

1. **Clarify outcomes, constraints, and boundaries.** Confirm the user-visible outcome, acceptance criteria, non-negotiable constraints (access control, multi-tenancy, client surface parity), and service ownership in [AGENTS.md](../../../AGENTS.md) and the project's architecture/stack docs. Ask only when a missing decision materially changes what you build.
2. **Define schemas, persistence, and isolation.** Put bounded `effect/Schema` wire contracts in the shared contracts package, single-owner database schemas and fail-closed tenant isolation (composite FKs + RLS) in the database package, and access policy checks in the authorization package. Keep every Effect service independently testable via `Context.Service` and lightweight layers.
3. **Implement backend, UI, and desktop.** Wire the edge/server runtime logic (keeping edge-incompatible drivers out of edge bundles), feature-scoped UI modules, pure client state reducers, and Schema-validated desktop IPC where applicable. Inject external HTTP/provider clients so every adapter is testable without mocks. Keep interactions instant with optimistic state and draft preservation on failure.
4. **Write oracle, recovery, and E2E tests.** Prove behavior with stateful `fast-check` oracles, tear/restart recovery tests, tenant-isolation tests, pure state tests, and real desktop + mobile Playwright walks (`bun run walk`). Run `bun run test:coverage` and audit every uncovered branch in files touched by the ticket: test it, delete it if dead, or explicitly report it as an untested boundary.
5. **Harden validation with mutation probes.** Audit wire bounds, cross-tenant edge cases, privacy rules, and failure paths. Add a mutation probe for every new security, isolation, routing, or validation invariant (every boundary file must have at least one probe) and require a 100% kill rate (`bun run test:mutations`) so tests cannot pass via theater.
6. **Provision and deploy to production.** Update the IaC stack using clean `<app>-<purpose>-<env>` names (never embedding conversation or branch context in deployed resource names), preview the plan, and deploy to `prod` as authorized.
7. **Refactor seams and enforce guardrails.** Review the diff for growing files, leaking dependencies, or drifting infra bindings. Extract clean module seams, encode any recurring boundary as an automated lint, DAG, or contract test with a negative test proving it fails on violation (check `audit-safeguard` first), and finish with `bun run verify` and `bun run test:mutations`.
8. **Verify user-facing outcomes live in prod.** Every ticket finishes by exercising the real user-facing outcomes against the live deployed production service (HTTP headers, live integrations, multi-client realtime behavior, durable database persistence, and two-tenant isolation) using a disposable test tenant, cleaning up all disposable probe data afterwards, and only then marking the ticket Done.

## Mandatory boundary checks (fix and test before Done)

Audit every ticket against these four invariants; if a gap exists, fix it and add the matching test + mutation probe before closing the ticket:

- **Multi-tenancy end-to-end:** Trace `tenantId` across every hop — edge/HTTP routing → stateful realtime session/hibernation state → transaction-scoped database tenant context → composite `(tenant_id, id)` FK + fail-closed RLS. Prove two tenants cannot see, follow, ping, or mutate each other's state (including after reconnect/hibernation wakeups), and probe tenant propagation with a mutation test.
- **Authorization wiring and open-by-default policy:** Explicitly provide the authorization layer in every runtime rather than relying on implicit missing-service defaults. Never turn a permission off or restrict an agent, bot, human, or feature without explicit owner approval twice. For every new guarded action, test both open-by-default behavior and graceful denial handling.
- **Typed errors and security headers:** Model failures with `Schema.TaggedError` (no `unknown` in Effect error channels). Never let an unhandled `Effect.runPromise` rejection escape a route handler — map every error explicitly (`Effect.match` / `Match.valueTags`) to a structured HTTP response with security headers, and test the failure status, body, and security headers.
- **Strictly required environment variables:** Never introduce optional env vars (`Config.option`, `Config.withDefault`, or `process.env.X ?? fallback`; enforced by `factory/no-optional-env-vars`). Test fail-fast error handling for blank or missing required config values.
