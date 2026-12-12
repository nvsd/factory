---
name: browser-testing
description: Exercise integrated browser workflows and debug visible regressions.
---

# Walk the actual flow

Use the running app with disposable data. Start at the normal entry point when discovery matters. Try a fresh input and follow through to the useful result. If the product promises persistence, reopen it. For shared state use independent browser contexts.

With [Playwright](https://playwright.dev/docs/best-practices), use role or label locators and retrying assertions on visible results. For example, after saving a new title, reload and locate the heading by that title. Avoid pauses and fragile CSS selectors.

Use replay for predictable UI events. State which boundary was simulated. Intercepting the save request can't establish database persistence. Capture the affected state when appearance matters. Keep a browser test only when a cheaper layer misses a consequential regression.
