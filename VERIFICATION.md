# Verification from first edit to release

A feature is complete only when the user can accomplish their intended outcome under realistic conditions, including unfamiliar inputs and recoverable failures. Every test, metric, trace and demonstration is subordinate to that outcome. Every claim needs an owner, repeatable evidence and a result that would disprove it.

## What to test (Keep bar)

Proof of a fix is not automatically a permanent test. Commit a permanent test only when both hold:

1. It catches a realistic regression that types, schemas, lint and existing tests miss.
2. Normal users would hit it, or it guards a high-consequence invariant (security, privacy, permissions, money or data integrity, migrations, idempotency, conflict recovery).

Extend an existing test at the lowest failing layer before adding a new file. Leave out compliance ceremony—feature-ID grep gates, mock-call mirrors and redundant checks—and exercise unfamiliar real-world inputs and recoverable failures instead of only canonical happy paths.

- **Wait on state, not clocks.** Drain workers, await persisted events or deferreds and use fake clocks (`TestClock`) for time logic. Never add sleeps, polling loops, wall-clock deltas or per-test timeout bumps to make a test pass. Check changed tests for flakes with `bun test <file> --rerun-each 10 --randomize`.
- **Prove before committing.** For user-reproducible bugs, prefer a repro script or scenario that fails on `base` and passes on `head` (with before/after captures for UI work) rather than committing brittle browser tests for visual or one-off fixes. Record `Tests kept: none` in the handoff or PR when a fix does not clear the keep bar.

## Daily checks

Install with `bun install --frozen-lockfile`. Install Chromium once with
`bun run playwright install chromium --only-shell`. On Linux add `--with-deps`.
After setup the default checks use local fixtures without credentials, deployments or provider charges.

| Command | Tier | Failure that stops the check |
| --- | --- | --- |
| `bun run check` | Inner loop | Architecture boundary violation, extra lockfile, or broken planner, contract, reference model, process recovery, competing writers or evidence validator |
| `bun run verify` | Pre-push | Anything in `check`, a missing document link, an incomplete profile, a drifted `CLAUDE.md` pointer or `AGENTS.md` + `PRINCIPLES.md` exceeding the agent-context budget |
| `bun run verify:deep` | CI / deep | Anything in `verify`, a surviving seeded mutation or local p95 above 10 ms for 1,000 write/replay pairs |
| `bun run walk` | Interaction / CI | Two Chromium contexts fail to converge across a stalled and dropped response |
| `bun run verify:release report.json` | Release | `verify:deep`, `walk` or candidate evidence fail |

Individual sub-checks (`bun test`, `bun run architecture`, `bun run mutate`, `bun run bench`) also run standalone when narrowing a failure.

The Verify workflow runs `verify:deep` and `walk` on pushes and pull requests. Weekly and manual runs also explore 5,000 sequences with a changing seed. Select **verify** as a required status check in each project's branch rules. The separate release workflow checks a supplied report against the selected commit. Make the publication job depend on **evidence** when adding a deployment. Neither workflow publishes. In larger products with model prompts or tool schemas, add a CI ratchet against measured context size so agent context cannot grow silently.

### Reproduce a failure

1. Write the action, visible result, invariant, owner and smallest counterexample in the feature guide. Observe it fail.
2. Change the owner. Run the focused test, affected integrations and real journey. Interrupt it and prove recovery.
3. For a generated failure copy the reported seed and shrink path into the command below. Save the minimized sequence as a named regression before changing the generator.
4. Record the result, environment, untested cases and evidence link in the guide, handoff and applicable milestone issue. Never put secrets, private prompts or customer identifiers into traces.

```sh
FC_SEED=1729 FC_RUNS=5000 bun test example/model.test.js
# Replace both values with the failure output
FC_SEED=1729 FC_PATH='0:0' bun test example/model.test.js
```

[fast-check](https://fast-check.dev/) (MIT) generates and shrinks sequences against an independent accepted-edit history. [Playwright](https://playwright.dev/) (Apache-2.0) drives isolated clients with local interception. Both are development dependencies with no hosted service required. The small mutation runner seeds specific mistakes in temporary copies of the example. Add defects as new invariants land. Switch to a general mutation engine if the hand-picked cases stop covering meaningful changes.

The [walk](verification/walk.js) logs synthetic actor and operation IDs, delivery result, dropped acknowledgement and service time. For a real adapter correlate request, operation, retry, model, gateway, tool, usage, elapsed time, cancellation and recovery across boundaries. Limit retention. The benchmark is a smoke ceiling for in-memory SQLite. Calibrate product budgets on representative devices.

The [architecture check](verification/architecture.js) scans JS and TS direct imports in client, web, mobile and contract paths. Keep server, storage, infra, adapters and domain implementations outside those layers. Add checks for project aliases, indirect dependencies, custom runtimes and infrastructure stages. The script check catches common mistakes. Isolate credentials and deployment permissions separately. Add typecheck, lint, formatting and production builds to verify as those tools enter the product.

## Release evidence

Prepare a sanitized report outside source control. Replace the example values with observations for the candidate SHA from `git rev-parse HEAD`. Pass its path locally or paste the JSON into **Check release evidence**. Workflow inputs and logs may be visible to collaborators. Keep raw records in an authorized system.

```json
{
  "commit": "<candidate SHA>",
  "scope": {
    "ui": "Command line only", "shared": "Single user", "privacy": "Public inputs only",
    "agent": "No inference", "hosting": "Runs locally", "billing": "Free", "voice": "Text only"
  },
  "checks": [{
    "id": "product", "source": "human", "owner": "Research",
    "outcome": "Four of five new users export a file unaided",
    "invariant": "At least four succeed", "counterexample": "Two need coaching",
    "reproduce": "Give five first-time users the same export task",
    "evidence": "Study record identifier", "direction": "min", "threshold": 4, "observed": 5
  }]
}
```

For every applicable scope set its value to true and add a check with the matching ID.
Use min for a floor and max for a ceiling. Define thresholds before collecting results.
Reviewers verify scope exclusions, observation provenance and linked records. The validator checks supplied values and cannot authenticate a human observation or a vendor export.

| ID | Source | Evidence to collect for the milestone |
| --- | --- | --- |
| product | human | Uncoached completion, hesitation, time versus workaround, return visits, retention and willingness to pay. State when to reconsider the hypothesis. |
| ui | integration | Desktop and phone, keyboard, reduced motion, accessible announcements, immediate controls, no loading placeholders or false empties. Check optimistic edits, rejection, selection, scroll, draft and focus. |
| shared | integration | Delay, duplicate, reorder, disconnect, reconnect, race decisions and restart. Clear during hydration, reject stale sessions and preserve acknowledged work. |
| privacy | integration | Switch actors, revoke access, expire presence and check private content stays out of following, search, summaries, logs and agent context. |
| voice | live | Verify explicit listening, visible indicator, navigation continuity, permission denial and cleanup on two devices. |
| agent | live | Resume a real isolated session, switch gateway, interrupt streaming, steer concurrently, replay tool calls and verify identity, one effect, time to first token and cancellation. |
| hosting | live | Measure cold/warm startup, usable preview, synchronization, recovery, idle spend and isolation. Inspect plan replacements, test backup restore and rollback with data intact, then stop the builder and fetch the published app. |
| billing | live | Reconcile usage from first turn through failures, idle time and retries. Test exhaustion, cancellation, replenishment, delayed events, ownership transfer and workload extremes. |

### Additional records for applicable scopes

For agent evaluations supply an **agent** object like the following. Freeze the same task set and harness across model/gateway pairs. Import prompts, instructions and tool schemas directly from source rather than copying them into the eval, add cases that fail before the fix plus control cases that guard ordinary work, compare multi-sample runs against a baseline on the same model, and run grader unit tests in CI while keeping paid model calls local. Compute SHA-256 from the independently captured output bytes. Keep expected artifacts outside the executing model's control. The [grader](verification/release.js) requires every task once per pair and rejects mismatches. For subjective work add blinded human review.

```json
{
  "tasks": [{"task":"export","digest":"<64 lowercase hex characters>","baseline":true}],
  "runs": [{"task":"export","model":"model-id","gateway":"gateway-id","source":"live",
    "digest":"<observed SHA-256>","cost":3,"elapsedMs":850}]
}
```

For billing supply a **billing** object. Use one closed period and currency with integer minor units. Use stable pseudonyms. Preserve the original payer per operation, a distinct event per attempt and one successful outcome per operation. Include failed, cancelled and idle rows. Record storage, backups and transfer under their cost category. Margin here is the amount remaining after all included costs. Zero successes yield a null unit cost.

```json
{
  "attempts": [{"event":"e1","operation":"o1","payer":"p1","category":"build","outcome":"success","cost":3}],
  "provider": [{"event":"e1","cost":3}],
  "invoice":3,"revenue":5,"minimumMargin":1
}
```

Use development, build or hosting for category. Export provider events and invoice totals independently. Investigate missing, delayed or duplicate events before closing the period.
