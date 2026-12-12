---
name: ai-evals
description: Evaluate model behavior, instructions, tool use and generated artifacts.
---

# Evaluate the capability

Identify the production instructions, schemas and model settings that actually reach the model. Use those inputs directly. Consult [case design](https://github.com/pingdotgg/t3code/blob/main/evals/README.md#rules-for-cases) for reproductions, controls and repeated trials. Choose the evaluator by the user's goal.

| Claim | Independent observation |
| --- | --- |
| Remembers a fact | Accept a paraphrase and reject a plausible wrong answer |
| Generates a usable artifact | Open it and exercise its intended use with unseen inputs |
| Calls a tool reliably | Inspect the lasting effect after retry |
| Follows a format | Parse and validate the required fields |
| Improves a subjective answer | Compare blinded samples using the same criteria |

If an evaluator changes, rerun known good and bad outputs against it. A model fix should still distinguish the original failure from valid alternatives. Report trial counts and variation. Keep live calls authorized and separate from offline replay.
