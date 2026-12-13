---
name: audit-safeguard
description: "Critically evaluate whether a bug, slop pattern, or risk warrants a permanent safeguard (type, lint rule, test, or doc) or should be fixed once with no new rule to avoid footguns and context rot."
---

# Evaluate whether a safeguard is worth adding

Every new lint rule, test harness, checklist line, or instruction carries an ongoing tax: token budget, false positives, maintenance friction, and incentives for workarounds. **This skill fails if it always recommends adding something.** "Fix the instance only and add no safeguard" is a first-class, expected verdict.

## Decision criteria

Evaluate each issue honestly against these six questions before proposing any prevention mechanism:

1. **Should we prevent it?**
   - Is this a recurring class of failure or a high-blast-radius boundary (security, tenant isolation, data loss, money/billing, silent failure)?
   - Or is it a one-off implementation oversight or unfinished feature that won't repeat once fixed?
2. **Is prevention worth the cost?**
   - Compare the expected harm of a recurrence against the ongoing cost of writing, running, explaining, and maintaining the safeguard.
   - If the bug is already obvious at runtime or trivial to spot in review, a permanent check rarely pays for itself.
3. **Is the safeguard itself a footgun?**
   - Will it produce false positives on legitimate code, force ugly workarounds, trigger `disable-next-line` spam, or push people/agents into test theater?
   - If enforcing it mechanically requires fragile heuristics or broad exceptions, reject the rule.
4. **Does it cause context rot?**
   - Never add prose to always-loaded instructions (`AGENTS.md`, root prompts) unless a mistake has already repeated and cannot be prevented in code.
   - Prefer zero-context safeguards over prompt-level rules: **simpler design / API seam > type or schema > local compiler/lint check > focused test > scoped doc > nothing**.
5. **Can we delete or tighten something existing instead?**
   - Before adding a new check, see if simplifying an API, removing a dead binding, or tightening an existing schema/type eliminates the entire class of error with *less* code.
6. **Can we actually verify the safeguard?**
   - If a rule or test cannot be proven to fail on the real mistake (and stay silent on valid code), do not add it.

## Output format

For each issue (or batch of issues), report a compact verdict table:

| Issue | Verdict | Why (blast radius, footgun risk, context rot) | Action (if any) |
| --- | --- | --- | --- |
| `<short name>` | `Fix only` / `Tighten design/type` / `Add mechanical check` / `Defer` / `Accept` | Concrete reasoning | Exact smallest change, or `None` |

## Anti-slop bias check

Before finalizing, audit your own recommendations:
- If every row recommends a new lint rule, doc, or checklist item, stop and cut the weakest ones.
- Never invent a process gate for a problem that is simply "the feature wasn't finished yet."
- If preventing an issue cleanly isn't possible without slop or context rot, explicitly say so and choose **`Fix only`** or **`Accept`**.
