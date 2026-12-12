---
name: effect
description: Use version-matched Effect APIs for typed failures, orchestration and resource lifetime.
---

# Find the installed API

Resolve `effect` from the package being changed. Check the lockfile or `bun pm ls --all` for its version, including any workspace override.

Read the installed package's `AGENTS.md` and the relevant section of its bundled docs. Follow its links to examples and declarations for the operation at hand. If missing, use [the official source](https://github.com/Effect-TS/effect) at the matching release. Check that examples from [the website](https://effect.website/docs/) target the same major version.

When changing resource lifetime, follow acquisition through interruption and release. Verify cleanup by observing the resource. For instance, after cancelling a stream, confirm the subscription closes.
