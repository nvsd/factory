---
name: audit-system-design
description: "Audit a system's infrastructure by inventorying every component, checking current official docs and connections in a dedicated per-component loop, and reviewing end-to-end cohesion."
---

# Audit system design and infrastructure

System design flaws rarely hide inside a single config line—they hide in mismatched defaults between a managed service's current docs and how the system connects to it, or in emergent gaps across seams. Audit component-by-component first, then evaluate the whole system cohesively.

## Phase 1: Inventory the system

Build a complete inventory from IaC definitions, deployment configs, environment bindings, runtime entry points, and architecture docs (never from memory):

- Compute runtimes (edge workers, stateful hubs/actors, containers, background workers, desktop shells)
- Persistence & caching (primary databases, connection poolers/proxies, object storage, KV/caches)
- Realtime & messaging (WebSockets, pub/sub, queues, cron/schedules, media/SFU/RTC services)
- Identity, security & observability (auth providers, secret stores, WAF/TLS/headers, logging/tracing/metrics sinks)
- External APIs & AI providers (gateways, model endpoints, webhooks, third-party SaaS)

## Phase 2: Per-component loop (docs + connections)

Run a dedicated loop for **each** inventoried component before moving to the next:

1. **Check current official docs:** Look up the current official documentation for the exact service, SDK, and version in use. Verify defaults and limits—especially caching defaults, connection pooling/transaction semantics, timeouts, hibernation/lifecycle rules, rate/size quotas, security/TLS settings, and billing triggers.
2. **Trace every connection:** Map every inbound caller and outbound dependency for this component:
   - What authenticates and routes into it, and how does tenant/user identity survive the hop?
   - What protocol, serialization, retry, and idempotency guarantees exist on each edge?
   - What happens on timeout, partial failure, cold start, reconnect, or stale read?
   - Are secrets, env vars, and bindings strictly required and scoped to the smallest blast radius?
3. **Record findings for this component:** Log concrete mismatches between actual configuration/usage and official docs or system requirements, citing the exact config file and doc fact.

## Phase 3: Cohesive system review

Zoom out and trace complete end-to-end flows across all components together:

- **Critical paths:** Trace read, write, realtime broadcast, auth/session, background delivery, and multi-tenant isolation end-to-end.
- **Emergent risks:** Check for read-after-write hazards (e.g. proxy caching on transactional queries), split-brain state across stores, missing transactional outboxes or idempotency keys, single points of failure, cascading retries, cost/latency amplification, and redundant or overlapping services.
- **Boundary discipline:** Apply `audit-restriction` before recommending new gates or lockdowns, and `audit-safeguard` before adding new automated checks or docs.

## Output format

1. **System inventory & connection map** (concise table or diagram of components and their edges).
2. **Per-component audit findings** (component, doc/connection mismatch, concrete failure mode, minimal fix).
3. **Cohesive system findings** (cross-cutting risks, simplifications/deletions, and explicitly deferred tradeoffs).
