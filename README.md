# Factory

Build with Bun, strict TypeScript and Effect. Start with one person and something they should be able to accomplish.

Use this repository as a template. Give your agent [the setup prompt](SETUP.md) and an idea. Include any references you want considered. Ask for a build in the same message if you're ready.

## Start manually

With [Bun](https://bun.sh) installed, run these from your new copy. Install the locked Effect and TypeScript dependencies once. No credentials needed.

```sh
bun install --frozen-lockfile
bun run start --name "Field Notes"
bun run profiles --profile web,api,shared
```

The first command creates PROJECT.md once and protects existing edits. The second suggests libraries without installing them. Run `bun run profiles` to see all choices.

## Find guidance

- [Agent instructions](AGENTS.md) and [principles](PRINCIPLES.md)
- [Product and milestones](docs/product.md), [design](docs/design.md) and [economics](docs/business.md)
- [Library choices](docs/stack.md), [engineering](docs/engineering.md) and [testing](docs/testing.md)

## Maintainers

`bun run check` type-checks the starter, validates the library profiles and runs the planner tests. `bun test` discovers tests across the repository except the [optional shared-state example](examples/shared-state/GUIDE.md), which installs and runs separately. Replace the template check with your product's checks as it takes shape. The included workflow runs only `bun run check`.

Use the [optional comparison exercise](docs/experiments.md) when changing agent guidance.
