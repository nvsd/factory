---
name: audit-restriction
description: "Critically evaluate any proposed or existing restriction, permission gate, block, or overbearing rule across security, product features, AI use, and agent capabilities—separating real safety boundaries from premature gating."
---

# Evaluate whether a restriction or gate is justified

Unnecessary restrictions, premature permission walls, and overbearing rules quietly kill usability, multiplayer flow, and agent usefulness. At the same time, missing a real boundary (tenant isolation, credential protection, private DMs, unauthorized external side effects) causes real harm. **This skill fails if it rubber-stamps every restriction OR blindly removes every guardrail.**

## Decision criteria

Evaluate any proposed or existing restriction, permission check, block, or policy across **security, product features, AI use, or agent/bot capabilities** against these six questions:

1. **What concrete harm does this prevent?**
   - Name a specific, realistic failure mode (data leak across tenants, credential exposure, unauthorized spending/deletion, private DM leakage, code corruption by a non-code actor).
   - Check whether existing real boundaries can be bypassed by client-supplied claims (e.g., derive identity from the server session when present without adding a login wall).
   - If the only justification is vague ("best practice", "just in case", "what if someone misuses it someday"), **do not add the gate**.
2. **Is it a real boundary or premature permissioning?**
   - **Real boundaries (keep/enforce):** tenant isolation (RLS + composite FKs), secret/credential protection, private DM boundaries, destructive/billable external side effects, and explicit architectural boundaries (e.g., only designated workers modify code).
   - **Premature gating (challenge/remove):** locking down public workspace features, blocking guest/collaborator participation, restricting models/tools/agents before a real abuse or cost issue exists, or turning off capabilities by default.
3. **Who or what does it block—and what breaks?**
   - Trace the impact on humans, guests, bots, coordinators, and coding agents.
   - Does this gate add friction to the primary workflow, force awkward workarounds, or prevent an AI/agent from observing or completing a legitimate task?
4. **Can we make the action reversible, observable, or scoped instead of blocked?**
   - Prefer **visibility, attribution, undo/recovery, and scoped isolation** (e.g., ReBAC open-by-default, isolated test tenants, audit/cost attribution, opt-in confirmation for irreversible actions) over hard bans.
5. **Is the rule overbearing or misaligned with actual risk?**
   - Check whether a narrow check (e.g., gating localhost origins only in prod, validating a URL scheme, scoping a token to one tenant) solves the exact risk without disabling legitimate workflows.
6. **Does tightening or adding this require explicit owner approval?**
   - Never silently turn off a permission or restrict an agent, bot, human, or feature. Surface the tradeoff clearly and get explicit confirmation before locking anything down.

## Output format

For each restriction or gate under review, return a concise verdict table:

| Restriction / Gate | Surface (`Security` / `Feature` / `AI` / `Agent`) | Verdict | Concrete harm vs. friction | Action |
| --- | --- | --- | --- | --- |
| `<name>` | `<surface>` | `Keep` / `Narrow` / `Replace with observability/undo` / `Remove` / `Needs explicit approval` | Specific reasoning | Exact change, or `None` |

## Anti-gatekeeping check

Before finalizing:
- Flag any restriction whose primary effect is slowing down legitimate users or agents without blocking a concrete, high-impact harm.
- Never invent new permission tiers, role matrices, or agent restrictions that were not asked for.
- If a real security boundary is needed, make it **narrow, fail-closed on the exact hazard, and invisible on the happy path**.
