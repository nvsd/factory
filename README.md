# Factory

Start an idea with a user, a visible outcome and a way to prove it worked. Pick libraries when the first workflow needs them.

## New project

Create a repository from Factory or copy its files into an empty directory. Install [Bun](https://bun.sh) and run the following from the root.

```sh
bun run start --name "Field Notes" --profile web
bun run verify
```

Open the generated `PROJECT.md`. Replace the prompts with a real user, one useful interaction, its cost and a failure case. The command writes a brief and a library plan. It leaves installation and provider accounts alone. Run `bun run profiles` to see the choices. The starter itself needs only Bun.

## Existing project

Keep Factory in a separate directory. Read the target's instructions and compare its actual dependencies with the [selection guide](STACK.md). Run the planner from Factory with `--profile existing`. Review the resulting brief before moving it into the target. Keep existing instructions, lockfiles, tooling, data contracts and deployment settings intact.

## Working agreement

| Decision | Start here |
| --- | --- |
| What should survive a change of stack? | [Principles](PRINCIPLES.md) |
| What exactly will a user do? | [Product](PRODUCT.md) · [Interaction design](UX.md) |
| Which library fits this situation? | [Stack](STACK.md) · [Profiles](profiles.json) |
| Who owns the data and what can fail? | [Engineering](ENGINEERING.md) · [Executable example](example/GUIDE.md) |
| Who pays and when do we stop? | [Business](BUSINESS.md) |
| What ships first? | [Roadmap](ROADMAP.md) |
| How should an agent start and leave the work? | [Agent instructions](AGENTS.md) · [Handoff](HANDOFF.md) |

## First prompt

> Read AGENTS.md and PROJECT.md. Inspect the repository and the matching tracker if connected. Describe the shortest demo that tests the idea. Reuse existing capabilities first. Select the smallest fitting library set, explain the tradeoff, then implement the first complete interaction and its failure case. Run the checks and leave a reproducible handoff. Keep secrets, billing changes and publication outside the demo.

Factory's checks cover the planner, document links and example. Extend the verification command with the product's own checks before calling a feature complete.
