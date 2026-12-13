# Proof and test ownership

Choose evidence that would change your mind. For a layout change, use the client and inspect the result. For billing, reconcile provider events against the ledger. A screenshot of a success message can only prove what the interface displayed.

## Proving a fix

Reproduce the problem with the smallest realistic input. Run the same action and assertion against the original and changed versions when practical. Keep the initial data and configuration comparable.

| Observation | Interpretation |
| --- | --- |
| The intended assertion fails before and passes after | Evidence for this fix |
| Both pass | The scenario missed the bug |
| Both fail | The issue remains or the scenario is wrong |
| Only the new version fails | Investigate a regression |
| Startup, navigation or setup fails | Inconclusive. Repair the reproduction. |

A short recording, temporary script, trace or direct observation can be enough. For new work, complete the actual task and inspect what the user can do with the result. A generated calculator should compute with fresh inputs and still work after reopening if saving is promised.

## Keeping a test

Ask which observable behavior matters, what credible regression breaks it and why existing safeguards miss it.

Keep coverage for consequential gaps. Examples include lost work, broken common workflows, permissions, incorrect charges, stuck runs and protocol incompatibility. Extend an existing case at the cheapest boundary that actually observes the failure. Delete temporary reproductions once they have served their purpose.

Exact text matters for wire formats and user-required copy. For a model's recommendation, check the meaning. For async work, await a committed event or visible result. Control time for scheduled behavior and isolate mutable state per test. Avoid arbitrary sleeps, implementation call sequences and test-only production switches.

For expensive suites, scope local checks to changed packages. Add a scenario runner only when rerunning the same journeys saves time. Keep live and billable checks explicit.

## Anti-theater proof (oracles & mutation probes)

Passing assertions are only proof if breaking the invariant makes them fail:

- **Stateful `fast-check` oracles + independent auditors:** Throw randomized sequences of writes, voids, stale revisions, idempotent replays and concurrent batches (`Effect.forEach(..., { concurrency: "unbounded" })`, never `Promise.all`) against real PGlite plus an independent state/book verifier. Lock every shrunk counterexample into a permanent deterministic regression test.
- **Mutation probes in isolated sandboxes:** Inject deliberate bugs into critical invariants (auth bypass, revision conflict bypass, cross-tenant write, rounding drift, HSTS/header stripping) in a temporary copy of the repo and require 100% kill rate. When building a Bun workspace mutation sandbox, recreate `sandbox/node_modules/@scope/*` symlinks pointing to `sandbox/packages/*` so workspace imports never resolve back to unmutated root files.
- **Baseline security & reliability tests:** Every multi-tenant service should verify OWASP BOLA/BFLA (vertical escalation + cross-tenant entity injection), raw-SQL composite FK rejection, webhook replay-window rejection (`300s`), CSV/spreadsheet formula-injection neutralization, transactional rollback outbox isolation, and TanStack DB optimistic rollback convergence via injectable transports.
