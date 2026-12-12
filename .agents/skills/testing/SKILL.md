---
name: testing
description: Select a reproduction and decide which regression tests deserve to stay.
---

# Test the behavior

Read [proof and ownership](../../../docs/testing.md). Find the closest existing test that observes the contract. Run the focused case, for example `bun test ./scripts/plan.test.ts -t "preserves user edits"`.

Drive the real entry point. Control clocks and external inputs when useful. Derive expectations from the user requirement. If moving coverage for a critical path, temporarily break the owner in an isolated copy and check the intended assertion fails.

For a retry, inspect the durable outcome after redelivery. A mocked call count cannot establish whether the second delivery charged twice. The [shared-state example](../../../examples/shared-state/GUIDE.md) demonstrates this distinction for stored edits.
