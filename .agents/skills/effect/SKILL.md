---
name: effect
description: Use version-matched Effect APIs for typed failures, orchestration and resource lifetime.
---

# Effect

Read `node_modules/effect/AGENTS.md` first. Identify the installed version with `bun pm ls --all` and the lockfile. Read the matching official [Effect documentation](https://effect.website/docs/), installed declarations and relevant package AGENTS.md or ai-docs when available. For prereleases consult the corresponding upstream revision. Avoid mixing major versions.

Keep pure decisions simple. Decode unknown values at the edge. Use `Effect.gen` inline, `Effect.fnUntraced` for reusable generators and `Effect.fn` for named spans. Use tagged errors for recoverable failures. Use Effect.gen for dependent operations and scoped acquisition for resources. Provide dependencies at the runtime boundary.

For example, interrupt a running stream and observe that its subscription closes and queued work stops. Use a controlled signal or test clock instead of racing a timer. Exercise real storage when the claim concerns transactions.
