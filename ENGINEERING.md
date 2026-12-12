# Architecture that survives a second client

Start with a single deployable. Put the first workflow in one feature folder. Extract a shared contract when a second runtime consumes it. Keep policy, validation and irreversible actions at the trusted owner.

| Owner | Responsibilities |
| --- | --- |
| Client | Interaction, focus, device access, drafts and reversible optimistic projections |
| Contract | Versioned requests, typed results, runtime decoding and stable operation IDs |
| Domain | Pure transitions, permissions, invariants and conflict rules |
| Storage | Transactions, migrations, durable receipts and recovery |
| Adapters | Network, model, media, payment and clock boundaries |

## Single write path

1. Generate one operation ID per intent. Preserve it while the action is pending.
2. Derive identity and audience from trusted context. Decode the payload and check access before exposing a resource or receipt.
3. Compare the actor, resource, operation ID and normalized request with the receipt. Reject changed content. Check the expected revision for a new write.
4. Atomically store the change, receipt and any outbox entry. Publish committed state. Scope transient presence separately.
5. On reconnect, restore a snapshot or cursor, replay pending operations and ignore older revisions. Preserve unresolved drafts.

See [the executable example](example/GUIDE.md). For a simple local program a single transaction may cover the whole workflow.

## Effect when it removes work

Use plain functions for pure logic. Decode unknown input with Schema. Use Effect.gen for orchestration, Effect.fn for named operations, tagged errors for expected failures and scoped resources for cancellation. Introduce services at real substitution boundaries. Provide dependencies once at the runtime edge. Check installed docs for your major version.

## Proof beside the owner

A feature GUIDE.md needs the visible outcome, invariant, counterexample and command to reproduce it. A change to a public contract needs an old-client test. A change to persistent data needs a restore check. A new dependency needs an explanation of the work it removes.

For TypeScript products, add typechecking, lint, formatting and a production build to verification. For shared UI, add a two-client Playwright walk. Keep production deploys and paid calls separate. Never mount production secrets in untrusted code or assume a client-side check authorizes access.

Use the [verification gates](VERIFICATION.md) to keep the checks reproducible. Each new runtime boundary needs a failing import example. Each additional storage owner needs its own restart and restore tests.
