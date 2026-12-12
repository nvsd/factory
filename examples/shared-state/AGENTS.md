# Shared-state example

Run commands here. This package owns its own dependencies and lockfile. The root check skips it. See [the walkthrough](GUIDE.md) for browser setup and fixture limits.

- [The store](store.ts) owns revision and receipt decisions. Keep the receipt and accepted edit in one transaction. A retry can acknowledge a past edit while returning a newer current value.
- Run `bun run check` for types, store, model and recovery tests. If the state machine changes, keep the reference model independent of the implementation.
- Run `bun run walk` for UI or transport fixture changes. Inspect both rendered saved values after retry. The [harness](walk.ts) controls delivery and actor identity. Claims about production transport, authorization or reload persistence require separate evidence.
