---
name: ai-evals
description: "Evaluate model-facing instructions, schema changes, recommendations or generated artifacts against real tasks and controls."
---

# Evaluate a capability

Use the production instructions and tool schemas. Select one sanitized failure and one ordinary task that should keep working. Run the original and candidate with the same model, settings and tools. For variable output, repeat both and inspect individual failures. Keep paid runs authorized and separate from offline tests.

| Claim | Independent observation |
| --- | --- |
| Recalls a decision | Accept a paraphrase and reject a plausible wrong answer |
| Generates a working artifact | Open it and use unseen inputs |
| Uses a tool safely | Inspect the lasting effect after retries |
| Follows a required format | Parse and validate the required fields |
| Improves subjective quality | Review blinded samples against the same criteria |

When the evaluator changes, rerun the known bad and good outputs before judging the model. See [worked cases](references/grading.md). Keep expected outcomes outside the executing agent's control. Report model, attempts, successes, cost when relevant, and the most informative failure.

For an experiment on Factory's instructions, use [the comparison exercise](../../../docs/experiments.md).
