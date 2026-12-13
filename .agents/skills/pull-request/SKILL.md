---
name: pull-request
description: "Review a branch or prepare an authorized pull request with user-visible changes, evidence and limitations."
---

# Review the change from the recipient's perspective

Find the actual target branch and merge base. Inspect the complete diff, including generated files, lockfiles, deletions and unrelated changes. Check local contribution guidance. Preserve others' work and avoid publishing without authorization.

Start with the requested outcome. Trace the changed behavior and likely regressions. Check that the evidence reaches the claimed boundary and that a passing test could detect the reported failure. For UI work inspect representative captures. For motion use a short recording when it helps.

Run the relevant checks against the final revision. Distinguish a clean result, a failed assertion and unavailable infrastructure. Confirm any temporary probes are gone. Explain scope changes, remaining uncertainty and migrations in plain language.

For a review, lead with actionable findings and locations. When opening or updating a PR, describe the problem, outcome and strongest evidence. Link useful artifacts after checking them for sensitive data. Inspect the remote head and required checks. A submitted build is still pending until it finishes.

- Pause and consider splitting when a PR exceeds ~500 non-test changed lines.
- Run `bun run lint:changed --committed --compact` before pushing.
- Include concrete before/after proof in Verification (note `Tests kept: none` when a narrow fix does not clear the permanent-test keep bar).
