---
name: browser-testing
description: "Exercise integrated web workflows, reproduce a browser bug or diagnose unstable Playwright interactions."
---

# Verify the workflow in a browser

Use the project's actual launch instructions and disposable data. Start at the normal entry point when navigation matters. Otherwise navigate directly to the affected state. Use a fresh value and follow the result to the next meaningful action.

Choose what runs for real. Replay can isolate rendering. An intercepted save cannot establish server persistence. Reopen a saved result from a fresh context when durability matters. For sharing, use distinct identities and verify the other person's view.

Prefer [role and label locators](https://playwright.dev/docs/locators) scoped to the relevant surface. Use [actionability](https://playwright.dev/docs/actionability) and [retrying assertions](https://playwright.dev/docs/test-assertions). Check the state the action changes. If a click works only when forced, find what intercepted it.

For a flaky journey consult [the browser diagnosis guide](references/races.md). For a visual change inspect hierarchy, focus, target movement and return navigation in the actual client. Capture the moment that would reveal the defect. Redact private data and explain any simulated boundary.
