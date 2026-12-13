# Choose the simplest owner

Write all source in strict TypeScript. Use Effect for orchestration and Schema for decoding. Start with one feature and one deployable when possible. Extract a contract when another runtime needs it. Use language and framework boundaries that fit the product.

| Situation | Approach |
| --- | --- |
| Local utility | Keep state with the local owner. A file or transaction may be enough. |
| Connected app | Derive identity from trusted context. Validate input and authorize access before reading or writing. Keep secrets server-side. |
| Optimistic shared editing | Preserve drafts, reconcile revisions and distinguish retries from new intent. See the [two-client example](../examples/shared-state/GUIDE.md). |
| Paid or irreversible effects | Check intent, durable receipts and provider idempotency. Reconcile uncertain outcomes before repeating a charge. See [economics](business.md). |
| Existing external clients | Exercise compatibility against the clients you still support. |
| Persistent data & IaC | Keep `infra/<service>/alchemy.run.ts`, Drizzle schemas and SQL migrations together behind a single DB gateway (zero raw `db.query` in services/routes). Protect production databases with `RemovalPolicy.retain()`, disable Hyperdrive read caching (`caching: { disabled: true }`) for transactional/financial reads, rehearse migrations on preview branches and test Postgres queries offline with `@electric-sql/pglite`. Name deployed resources using plain, descriptive `<app>-<purpose>-<environment>` names (e.g., `app-api-prod`, `app-attachments-staging`)—never include conversation context, session references, or ephemeral task labels that only make sense inside a chat. |
| Multi-tenant isolation | Enforce membership/role checks at every entry point, scope every query by tenant ID, and add **composite foreign keys** (`UNIQUE (tenant_id, id)` on parents + composite FKs on children in both SQL and Drizzle `schema.ts`) so even raw SQL cannot cross-link entities across tenants. Add Postgres RLS (`pgTable.withRLS(...)` in Drizzle v1, `(SELECT NULLIF(current_setting(..., true), ''))` InitPlan, transaction-scoped `set_config(..., true)` under Hyperdrive/PgBouncer) once real Postgres staging roles are live. |
| Typed errors & boundaries | Centralize `Schema.TaggedErrorClass` definitions and an exhaustive `Match.valueTags` HTTP/RPC mapper in `packages/contracts`; never compare or construct `_tag` manually (`factory/no-manual-tag-comparison`, `factory/no-manual-tagged-construction`). |
| Environment configuration | **No optional environment variables ever.** Require every env var explicitly via Effect `Config` (`Config.NonEmptyString`, `Config.Port`, `Config.Redacted` for secrets) or non-optional fields on `WorkerEnv`, and fail fast at startup/deploy when missing. Never use `Config.option`, `Config.withDefault`, `Config.orElse`, `process.env.X ?? default`, `if (process.env.X)`, or optional `*Env` properties (`factory/no-optional-env`). Switch offline test adapters vs. live providers via explicit Effect `Layer` composition, never by probing env var presence. |
| Security & post-quantum baseline | Use symmetric/hash primitives in app code (zero RSA/ECC keys or JWTs), 256-bit opaque session tokens (`crypto.getRandomValues(new Uint8Array(32))` for 128-bit post-quantum security under Grover's algorithm), HSTS (`max-age=63072000; includeSubDomains; preload`) + `X-Content-Type-Options: nosniff` + `Referrer-Policy` on every Worker response, constant-time HMAC + 300s replay-window checks on webhooks, and OWASP formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`) on CSV/spreadsheet exports. |
| Durable intent & side effects | Decide state transitions without I/O. Commit events, projections, receipts and outbox rows in one transaction, then execute external I/O after commit in a worker. Never put external network calls inside a database transaction. |
| Desktop native isolation | Never load crash-prone native modules on the Electron main startup path; isolate them in child processes or workers with deadlines. |
| Long-running work | Make cancellation and cleanup explicit. Check what survives a restart. |
| Hosted applications | Check isolation, cold starts and idle spend. Fetch the published app after the builder stops. |

Use the [Effect guide](../.agents/skills/effect/SKILL.md) for Effect work. Keep pure decisions easy to call independently.

Let real failures motivate boundaries. For example, use package exports or a lint rule to prevent a client from pulling in server code. Keep ordinary checks offline. Separate deployment credentials and live provider work from untrusted changes.
