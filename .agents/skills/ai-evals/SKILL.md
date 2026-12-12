---
name: ai-evals
description: "Compare model decisions and output quality when prompts, tool descriptions or schemas change."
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

When the evaluator changes, rerun the known bad and good outputs before judging the model. See [worked cases](references/grading.md). Use separate reviewer-controlled cases for held-out comparisons. Never score the worked examples as fresh trials. Report model, attempts, successes, cost when relevant, and the most informative failure.

For tool execution and recovery, inspect the actual effects independently of the model’s explanation.
