---
name: testing
description: "Decide how to prove a change, review coverage, or resolve a conflict between a failing test and the requested outcome."
---

# Choose evidence and ownership

Start from [the test policy](../../../docs/testing.md). State the behavior in user terms. Find the cheapest boundary that observes it. A parser can establish validity, a database reader can establish durability, and a second client can establish delivery.

Reproduce with comparable data on the original and changed code when possible. Locate the first failing assertion. A missing fixture, failed login or crashed process is a setup problem. Confirm the intended assertion actually runs. For new functionality, complete the task with an input outside the demo.

When a test appears wrong, find the independent requirement. Try a valid alternative and a plausible wrong result. For example, a static export can be correct without a button. Check the exported contents and separately exercise an interactive export before changing a shared assertion.

Keep a test only for a consequential gap. Extend the closest existing case. When moving important coverage, break that behavior in a disposable copy and check that the intended assertion fails. Restore the copy and rerun. Remove temporary probes once they have served their purpose.
