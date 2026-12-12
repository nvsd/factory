---
name: browser-testing
description: Exercise integrated browser workflows and debug visible regressions.
---

# Choose what runs for real

Start from the user's normal entry point when discovery or navigation matters. Otherwise reach the affected state directly with disposable data. Change the input from the demonstration and inspect the result a user would rely on.

- For layout and interaction, use the actual client. Capture the relevant state for visual changes and the transition for motion.
- For persistence, reopen the saved result through the real read path. For shared state, observe the result from another independent client.
- For provider behavior, identify the last real boundary. An intercepted response can demonstrate client recovery while leaving transport and storage unverified.

When automating, consult Playwright's [locators](https://playwright.dev/docs/locators), [actionability](https://playwright.dev/docs/actionability), [assertions](https://playwright.dev/docs/test-assertions) and [isolation](https://playwright.dev/docs/browser-contexts) as needed. For timing bugs, see [state-based waits](https://github.com/anomalyco/opencode/blob/dev/.opencode/skills/app-e2e-tests/SKILL.md#wait-for-state-not-time-races-ci-found). For paired before and after runs, see [scenario design](https://github.com/pingdotgg/t3code/blob/main/docs/internals/15_testing.md#scenarios).
