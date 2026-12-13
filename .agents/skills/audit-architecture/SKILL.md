---
name: audit-architecture
description: "Audit a codebase's architecture by inventorying every package and module boundary, checking framework docs and dependencies in a dedicated per-module loop, and reviewing end-to-end cohesion."
---

# Audit codebase architecture

Architectural drift happens when ownership blurs, runtime boundaries leak, or libraries are used against their grain. Inventory every package and module boundary, audit each one in a dedicated loop against current library docs and its connections, then evaluate the codebase as a cohesive whole.

## Phase 1: Inventory the codebase

Build a complete inventory from workspace manifests, entry points, build/bundle targets, and the dependency graph (never from assumptions):

- Apps and runtime targets (web, desktop main/preload/renderer, edge/server workers, CLI/scripts, infra IaC)
- Shared packages (contracts/schemas, database/persistence, auth/authorization, observability, UI/design systems, lint/tooling)
- Feature modules, state stores, boundary adapters, and test harnesses

## Phase 2: Per-module loop (docs + connections)

Run a dedicated loop for **each** inventoried package or major module before moving to the next:

1. **Check current library/runtime docs:** For the key frameworks, SDKs, and runtimes this module depends on (and their installed versions), verify idiomatic patterns, runtime compatibility (edge vs Node vs browser), and deprecated or footgun APIs.
2. **Trace every connection:** Inspect all inbound importers and outbound dependencies for this module:
   - **Single ownership:** Does this module own one clear responsibility, or does it duplicate logic/schemas/queries owned elsewhere?
   - **Boundary direction:** Do dependencies flow cleanly down the DAG with no cycles, no edge/browser contamination from Node-only or test-only code, and no deep-import bypasses?
   - **Seams & testability:** Are untrusted inputs parsed with schemas at the seam, failures modeled with typed errors, and external side effects injected via clean service layers so the module is independently testable?
   - **Size & cohesion:** Are files growing into god-modules or mixing pure domain logic with transport/UI wiring?
3. **Record findings for this module:** Note concrete boundary leaks, ownership overlaps, unidiomatic library usage, or untestable seams with exact file paths.

## Phase 3: Cohesive codebase review

Zoom out and trace how a typical feature moves across the entire repository:

- **End-to-end slice:** Follow one feature from wire contract → database gateway → server/edge handler → client state/sync → UI/desktop surface → verification tests.
- **Cross-cutting cohesion:** Check for duplicate sources of truth, inconsistent error/auth/tenant handling across routes or surfaces, dead abstractions, bundle bloat, and drift between documented architecture and actual imports.
- **Guardrail discipline:** Fix structural drift directly; apply `audit-safeguard` before adding any new lint rule, DAG check, or doc, and explicitly report any refactors you choose to defer (and why).

## Output format

1. **Codebase inventory & dependency map** (packages/surfaces, their single owner role, and runtime targets).
2. **Per-module audit findings** (module, doc/boundary/ownership issue, concrete impact, minimal refactor).
3. **Cohesive architecture findings** (cross-cutting patterns, deletions/simplifications, and deferred refactors).
