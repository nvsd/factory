---
name: effect
description: "Work on Effect types, schemas, services, typed failures, test layers, cancellation or resource lifetime."
---

# Work from the installed Effect version

Resolve `effect` from the owning package. Use `bun pm ls --all` and the lockfile to check versions and overrides. Read the installed package's AGENTS.md and relevant bundled docs, declarations and examples. If missing, consult [the official source](https://github.com/Effect-TS/effect) at the matching release. Check the major version before using examples from [the website](https://effect.website/docs/).

Trace one real entry point. Decode unknown input with Schema, call the operation, and translate expected failures at the boundary. Use typed decoders when the encoded type is already known. Keep pure decisions synchronous. Use generators for dependent steps and named Effect functions when a span helps diagnose the workflow.

When a requirement leaks into callers, inspect the layer that should supply it. Provide dependencies at the runtime edge. Preserve error causes and handle expected failures specifically. A blanket fallback can turn an unavailable service into a false empty result.

For a resource, identify who acquires it, which scope owns it and what closes it. Interrupt a running operation and observe cleanup, including work still queued. Use test services for controlled time and output. Use real temporary resources when verifying locks or persistence.

Run the owning package's type check. In Factory use `bun run typecheck` and `bun run lint:types`. Resolve the underlying issue before considering a narrow, explained exception.
