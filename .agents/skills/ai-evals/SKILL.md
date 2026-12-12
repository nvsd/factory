---
name: ai-evals
description: Evaluate model behavior, instructions, tool use and generated artifacts.
---

# Evaluate the capability

Use the production instructions and schemas. Start with a sanitized failing task and an ordinary control that should continue working. Run a baseline and candidate on the same model and settings. Repeat variable cases and inspect failures. Keep paid runs explicit and separate from offline checks.

| Claim | Observation |
| --- | --- |
| Remembers a decision | Correct fact across turns, allowing paraphrases |
| Generates a working tool | Run the artifact on unseen inputs |
| Uses a tool safely | Authorized lasting effect, including after retry |
| Follows a format | Parse and validate required fields |
| Improves a subjective answer | Blind comparison against the same criteria |

Keep expected outcomes independent of the model. Exact bytes matter only for exact outputs. Track cost and latency when comparing gateways. Distinguish replay from live inference. See [T3's evals](https://github.com/pingdotgg/t3code/tree/e74fe0786b693dda1ce0a32ffafecd62f2f7499c/evals) and the [Factory comparison](../../../docs/experiments.md).
