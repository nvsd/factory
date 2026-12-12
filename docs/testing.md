# Proof and test ownership

Choose evidence that would change your mind. For a layout change, use the client and inspect the result. For billing, reconcile provider events against the ledger. A screenshot of a success message can only prove what the interface displayed.

## Proving a fix

Reproduce the problem with the smallest realistic input. Run the same action and assertion against the original and changed versions when practical. Keep the initial data and configuration comparable.

| Observation | Interpretation |
| --- | --- |
| The intended assertion fails before and passes after | Evidence for this fix |
| Both pass | The scenario missed the bug |
| Both fail | The issue remains or the scenario is wrong |
| Only the new version fails | Investigate a regression |
| Startup, navigation or setup fails | Inconclusive. Repair the reproduction. |

A short recording, temporary script, trace or direct observation can be enough. For new work, complete the actual task and inspect what the user can do with the result. A generated calculator should compute with fresh inputs and still work after reopening if saving is promised.

## Keeping a test

Following [OpenCode](https://github.com/anomalyco/opencode/blob/c542d43e5a345dab54128787c1b1b706686704b4/packages/app/AGENTS.md#L210-L220) and [T3 Code](https://github.com/pingdotgg/t3code/blob/e74fe0786b693dda1ce0a32ffafecd62f2f7499c/docs/internals/15_testing.md), ask which observable behavior matters, what credible regression breaks it and why existing safeguards miss it.

Keep coverage for consequential gaps. Examples include lost work, broken common workflows, permissions, incorrect charges, stuck runs and protocol incompatibility. Extend an existing case at the cheapest boundary that actually observes the failure. Delete temporary reproductions once they have served their purpose.

Exact text matters for wire formats and user-required copy. For a model's recommendation, check the meaning. For async work, await a committed event or visible result. Avoid arbitrary sleeps, implementation call sequences and test-only production switches.

For expensive suites, scope local checks to changed packages. Add a scenario runner only when rerunning the same journeys saves time. Keep live and billable checks explicit.
