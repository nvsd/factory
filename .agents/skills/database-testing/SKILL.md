---
name: database-testing
description: "Test persistence, transactions, concurrent writes, schema upgrades or recovery after an interrupted operation."
---

# Verify durable state

Use a disposable database matching the relevant engine and configuration. Check the target identity before writes. In-memory storage can test transitions. Use file-backed storage or a separate service to verify restart behavior.

Write through the normal path and observe through a fresh connection. For atomic operations, trigger failure between related writes and inspect both records. For competing writers, coordinate readiness before release and check the documented conflict rule. Retries must preserve the original actor and operation.

For migration, start with representative old data and include empty, large and constrained records. Rehearse upgrade and the supported recovery path on a copy. Compare application reads, relationships and values after reopening. Confirm the backup can actually be restored before depending on it.

For the optional shared-state example run `bun test ./recovery.test.ts` from its directory on a supported platform. If recovery fails, separate startup errors, missing commits, lost receipts and stale reads. Close resources before removing disposable data.
