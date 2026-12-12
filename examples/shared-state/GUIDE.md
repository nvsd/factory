# One edit, one effect

Two people rename a shared item. The first edit wins. Its acknowledgement gets lost. Another edit lands. Replaying the original operation must acknowledge the first commit without rolling back the newer title.

From `examples/shared-state`, run `bun install --frozen-lockfile` and `bun run check`. Read [the server function](store.ts) and [the races](store.test.ts).

| Response | What the client does |
| --- | --- |
| applied | Replace the optimistic edit with the returned revision. |
| replayed | Clear the outbox entry. Keep the newest revision seen. |
| conflict | Keep the draft beside the latest value. A deliberate edit gets a fresh ID. |
| reused | Stop retrying. An ID was reused for different content. |
| invalid | Preserve editable text and explain the input constraint. |

This teaching example has one resource, trusted actor IDs and an in-memory SQLite database by default. Production needs authorization and retention limits for the edit log. Keep one store per resource. A paid external side effect also needs durable dispatch and provider idempotency or reconciliation. A database transaction alone cannot guarantee exactly-once delivery to a provider.

Pass a file to openStore to retain the edit log. A forced process exit used to lose both the accepted title and its receipt. Run `bun test ./recovery.test.ts` to check recovery. The primary key sets the order and the unique actor and operation pair identifies a retry. The immediate transaction serializes writers.

Install Chromium with `bun run playwright install chromium --only-shell`, then run `bun run walk` for the [client fixture](client.html). The browser harness bundles [the TypeScript client](client.ts) in memory. It assigns the trusted actor and deliberately drops the first acknowledgement after commit. Two independent contexts must agree on the second title after retry. The fixture skips authentication, real transport and page reload persistence.

## Further experiments

- Replay a generated failure with `FC_SEED=1729 FC_PATH='0:0' bun test ./model.test.ts`. Substitute the seed and shrink path from fast-check. Set FC_RUNS to explore more schedules.
- Run `bun run mutate` to check whether five specific defects in this store are detected.
- Run `bun run bench` for a local SQLite smoke check. Its 10 ms p95 ceiling applies only to this example.
