---
name: debugging
description: "Reproduce a defect, distinguish setup failures from product failures, or isolate the cause of an intermittent regression."
---

# Find the first wrong result

Choose the smallest user action that exposes the complaint. Preserve the original input, account scope, build and relevant state. Repeat once without changing the environment. Record the first unexpected observation and a nearby case that works.

Trace one operation across its boundaries. At each step ask what the receiver actually observed. For a missing edit compare the dispatch, authoritative write, readback and rendered revision using the same operation ID. Start at the boundary that most cheaply separates competing explanations.

Change one factor. If a clean profile fixes the problem, compare stored state before resetting anything. For an intermittent failure capture a short event sequence with correlation IDs. Protect secrets. For a regression with a reliable reproduction, narrow the revision range in an isolated checkout.

Fix the owner and rerun the original and neighboring cases. Remove temporary logging. When a failure remains intermittent, report attempts and uncertainty. A successful retry alone cannot explain the cause.
