# Continue the work

Only describe engineering work done in the new project. For prior products, link to the outcome and feature inventory without including any implementation details.

Update this file when pausing or transferring ownership. Keep it short enough to read before touching code.

- **Checkout** — Repository, branch, commit and any local-only files needed.
- **Intent** — Current demo, tracker links and acceptance criteria.
- **Run** — Tool versions, install command, start command and local route.
- **Configuration** — Variable names and where authorized credentials live. Omit values.
- **Proved** — Exact command, observed result and environment. Distinguish local fixtures, emulators, live providers and production. Note `Tests kept: none` when proof did not clear the permanent test keep bar (e.g. a base-fails / head-passes repro or before/after captures).
- **Open** — First failing step, expected behavior, actual result and smallest reproduction.
- **Decisions** — Why the current approach won and what evidence would change it.
- **Next** — One concrete action, its owner and any necessary approval.

For the next session, read AGENTS.md and PROJECT.md, inspect actual Git state and current tracker decisions, reproduce the last result and continue from the first missing proof.

Use the [evidence format](VERIFICATION.md) for release decisions. Include the failing seed and minimized sequence for generated failures. Keep raw private evidence in its authorized system.
