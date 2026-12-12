# One edit, one effect

Two people rename a shared item. The first edit commits but its acknowledgement gets lost. Another edit lands. Replaying the original operation must acknowledge the first commit without rolling back the newer title.

From `examples/shared-state`, run `bun install --frozen-lockfile` and `bun run check`. Read [the server function](store.ts) and [the races](store.test.ts).

| Response | What the client does |
| --- | --- |
| applied | Show the returned title and remember its revision. |
| replayed | Clear the pending request. Explain when a newer title has superseded the saved edit. |
| conflict | Keep the draft beside the latest value. A deliberate edit gets a fresh ID. |
| reused | Explain the ID collision. Keep the draft and use a fresh ID on the next explicit save. |
| invalid | Preserve editable text and explain the input constraint. |

The saved title changes on a server reply or manual refresh. Pending text stays in the input. A transport failure offers Retry with the same ID while the draft remains unchanged. There is no background subscription or durable client outbox.

This teaching example has one resource, trusted actor IDs and an in-memory SQLite database by default. Production needs authorization and retention limits for the edit log. Keep one store per resource. A paid external side effect also needs durable dispatch and provider idempotency or reconciliation. A database transaction alone cannot guarantee exactly-once delivery to a provider.

Pass a file to openStore to retain the edit log. A forced process exit used to lose both the accepted title and its receipt. Run `bun test ./recovery.test.ts` to check recovery. The primary key sets the order and the unique actor and operation pair identifies a retry. The immediate transaction serializes writers.

Install Chromium with `bun run playwright install chromium --only-shell`, then run `bun run walk` for the [client fixture](client.html). The browser harness bundles [the TypeScript client](client.ts) in memory. It assigns the trusted actor and deliberately drops the first acknowledgement after commit. After retry it reads the saved title in both independent browser contexts and checks revision 2 in the store. It then submits whitespace, injects a reused ID at the request boundary, and submits a stale edit. It checks draft preservation and deliberate resubmission with a fresh ID. The fixture skips authentication, real transport and page reload persistence.

## Further experiments

- Replay a generated failure with `FC_SEED=1729 FC_PATH='0:0' bun test ./model.test.ts`. Substitute the seed and shrink path from fast-check. Set FC_RUNS to explore more schedules.
- Run `bun run mutate` to check whether five specific defects in this store are detected.
- Run `bun run bench` for a local SQLite smoke check. Its 10 ms p95 ceiling applies only to this example.
