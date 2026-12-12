# Working in this repository

Read [Principles](PRINCIPLES.md) and the local project brief first. If PROJECT.md is missing, inspect the app and current request before generating one. Existing repository instructions govern adoption. Read the closest GUIDE.md before changing an area.

## Start

- Inspect Git status, package scripts, lockfiles and tests. Preserve unrelated edits. Use fictional data for examples.
- Read [Product](PRODUCT.md), [UX](UX.md), [Business](BUSINESS.md) and [Roadmap](ROADMAP.md) for the affected flow. If a tracker is connected, read the matching milestone, acceptance criteria and recent decisions. Report disagreements with observed behavior. Keep external changes within the user's authorization.
- State the user action, expected visible result, owner and simplest failure that would disprove it. Reproduce the failure or write a failing test. Deliver one complete workflow.

## Implement

- Consult [Stack](STACK.md) and [Engineering](ENGINEERING.md). Prefer Bun wherever supported. Preserve runtime boundaries. Check current official docs, release channels, compatibility, license and price before adding a dependency. Pin the chosen version and commit the lockfile.
- For Effect work, first read the installed effect/AGENTS.md, relevant ai-docs examples and declarations. Check the workspace root and local node_modules. Never mix snippets from different major versions.
- Keep domain rules server-side for connected products. Share schemas and commands across clients. Model local-only apps around an explicit local data owner. Keep secrets out of clients, generated files and logs.
- Put the invariant, failure and verification command beside its owner. Use a focused test or type to enforce it. Avoid speculative frameworks and duplicate abstractions.

## Finish

Run `bun run verify` in Factory. Add product-specific checks as the app grows. For UI work exercise keyboard, narrow screens, reduced motion and failed requests. For shared state use independent clients and a lost acknowledgement. For AI separate fixture results from real inference. Keep default verification offline and non-billable.

Leave a [handoff](HANDOFF.md) with exact commands, observed results, untested paths and next action. Never report a deployment, payment or completed job from optimistic state.
