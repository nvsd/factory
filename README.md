# Factory

Build with Bun, strict TypeScript and Effect. Start with one person and something they should be able to accomplish.

Use this repository as a template. Give your agent [the setup prompt](SETUP.md) and an idea. Include any references you want considered. Ask for a build in the same message if you're ready.

## Start manually

With [Bun](https://bun.sh) installed, run these from your new copy. Install the locked toolchain once. No credentials needed.

```sh
bun install --frozen-lockfile
bun run start --name "Field Notes"
bun run profiles --profile web,api,shared
```

`start` creates PROJECT.md once and protects existing edits. `profiles` suggests libraries without installing them. Run `bun run profiles` to see all choices.

## Find guidance

- [Agent instructions](AGENTS.md) and [principles](PRINCIPLES.md)
- [Product and milestones](docs/product.md), [design](docs/design.md) and [economics](docs/business.md)
- [Library choices](docs/stack.md), [engineering](docs/engineering.md) and [testing](docs/testing.md)

## Check your work

`bun run check` runs strict TypeScript with Effect diagnostics, type-aware Oxlint, structural checks, Oxfmt in check mode, Knip, profile validation, Bun tests and lint rule tests. The same command runs in CI. It leaves source files untouched.

- Run `bun test` or pass a test file for quick feedback. Use `effect/testing` for controlled services. See the [CLI test](scripts/plan.test.ts).
- Run `bun run lint:changed` for staged, unstaged and untracked TypeScript files. Pass a base such as `bun run lint:changed origin/main` to include branch changes since the merge base.
- Run `bun run knip` for unused files, dependencies and unresolved imports. Register dynamic entry points in [knip.json](knip.json) before acting on a report. It excludes the example and accounts for the Effect compiler plugin and lint tools loaded by the wrapper.
- Use `bun run lint:types` for [Oxlint and Effect rules](.oxlintrc.json). Run `bun run lint:patterns` for chained assertions and arbitrary sleeps in tests. Add passing and failing examples for new patterns and run `bun run test:rules`.
- Run `bun run format` to format TypeScript source. Run `bun run typecheck`, `bun run lint` or `bun run format:check` individually to investigate a failure.
- Explore optional testing tools with `bun run profiles --profile property,browser`. Install only the packages the workflow needs.

The [shared-state example](examples/shared-state/GUIDE.md) has an independent install and checks. Root checks skip it.

Use the [optional comparison exercise](docs/experiments.md) when changing agent guidance.
