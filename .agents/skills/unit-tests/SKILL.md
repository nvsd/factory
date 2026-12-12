---
name: unit-tests
description: "Implement and troubleshoot focused Vitest and Effect tests for a chosen behavior."
---

# Make one failure reproducible

Start with the owning package's test command. In Factory, try `bunx vitest run scripts/plan.test.ts -t "preserves user edits"`. Read the test setup and trace the real entry point. Choose an expected result independent of the implementation. Replace only dependencies outside the claim.

- For scheduling, cancellation and background work, use [completion signals and clocks](references/async.md).
- For failing suites that pass alone, process tests or temporary state, use [isolation and diagnosis](references/isolation.md).
- For delivery order, retries and other combinations, use [generated sequences](references/properties.md).

For console output, provide TestConsole to the operation and read its lines inside the same Effect. For process exit behavior, launch the actual CLI in an isolated directory. For service behavior, share the test layer only for the lifetime of that test.

Run the narrow case, then its neighboring suite. If the failure vanishes only with isolation or retries, keep investigating the shared state. Report a timing observation separately from a correctness assertion.
