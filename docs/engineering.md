# Choose the simplest owner

Write all source in strict TypeScript. Use Effect for orchestration and Schema for decoding. Start with one feature and one deployable when possible. Extract a contract when another runtime needs it. Use language and framework boundaries that fit the product.

| Situation | Approach |
| --- | --- |
| Local utility | Keep state with the local owner. A file or transaction may be enough. |
| Connected app | Derive identity from trusted context. Validate input and authorize access before reading or writing. Keep secrets server-side. |
| Optimistic shared editing | Preserve drafts, reconcile revisions and distinguish retries from new intent. See the [two-client example](../examples/shared-state/GUIDE.md). |
| Paid or irreversible effects | Check intent, durable receipts and provider idempotency. Reconcile uncertain outcomes before repeating a charge. See [economics](business.md). |
| Existing external clients | Exercise compatibility against the clients you still support. |
| Persistent data & IaC | Keep `infra/<service>/alchemy.run.ts`, Drizzle schemas and SQL migrations together. Protect production databases with `RemovalPolicy.retain()`, rehearse migrations on preview branches and test Postgres queries offline with `@electric-sql/pglite`. |
| Durable intent & side effects | Decide state transitions without I/O. Commit events, projections, receipts and outbox rows in one transaction, then execute external I/O after commit in a worker. Never put external network calls inside a database transaction. |
| Desktop native isolation | Never load crash-prone native modules on the Electron main startup path; isolate them in child processes or workers with deadlines. |
| Long-running work | Make cancellation and cleanup explicit. Check what survives a restart. |
| Hosted applications | Check isolation, cold starts and idle spend. Fetch the published app after the builder stops. |

Use the [Effect guide](../.agents/skills/effect/SKILL.md) for Effect work. Keep pure decisions easy to call independently.

Let real failures motivate boundaries. For example, use package exports or a lint rule to prevent a client from pulling in server code. Keep ordinary checks offline. Separate deployment credentials and live provider work from untrusted changes.
