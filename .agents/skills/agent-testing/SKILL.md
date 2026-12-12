---
name: agent-testing
description: "Verify execution after an agent decides to act, including delegation, tool effects, interruption and replay."
---

# Follow one run to its consequence

Pick an observable task and an independent observer. For a file edit, inspect the final file through a new reader. For generated software, open the saved build and use it. For messaging or billing, use an isolated receiver and disposable records.

Replay controlled responses through the real orchestration path for deterministic bugs. Deliver a tool result twice, interrupt a stream or restart after the tool succeeds but before acknowledgement. Use the same operation identifier when the product treats this as a retry. Verify the outcome, the final status and the absence of duplicate effects.

For cancellation, distinguish a queued request, in-flight work and an already committed change. Verify where work stopped and how a partial result is represented. For delegation check that the right actor received only the intended context and that a child failure reaches the parent.

If the UI says done but the result is absent, compare the run, receipt and saved revision. A replay can establish orchestration behavior. Use authorized live trials for claims about real model choice or provider support.
