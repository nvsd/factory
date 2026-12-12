---
name: testing
description: Select a reproduction and decide which regression tests deserve to stay.
---

# Choose the boundary

Use [the local test policy](../../../docs/testing.md) to decide what deserves permanent coverage. Find the real entry point and the nearest existing case that observes the outcome. Run that case against the original and proposed behavior when possible.

| Problem | Where to look |
| --- | --- |
| Unsure which layer owns a regression | [Test selection](https://github.com/pingdotgg/t3code/blob/main/docs/internals/15_testing.md#what-to-test) and [overlapping coverage](https://github.com/anomalyco/opencode/blob/dev/packages/app/AGENTS.md#tests) |
| Async work completes after the command returns | [Completion signals](https://github.com/pingdotgg/t3code/blob/main/docs/internals/15_testing.md#waiting-for-work) |
| Flaky timers, child processes or leaked state | [Unit test isolation and timing](https://github.com/anomalyco/opencode/blob/dev/.opencode/skills/unit-tests/SKILL.md) |
| Failure only in a rendered browser | [Browser workflow](../browser-testing/SKILL.md) |

When moving critical coverage, temporarily break the owning behavior in an isolated copy. Check that the intended assertion catches the defect. Restore the original and rerun it. A crash, missing fixture or unrelated assertion proves nothing about the behavior.
