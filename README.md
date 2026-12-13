# Factory

Build with Bun, Bun workspaces, strict TypeScript, Effect, React, Electron and OpenAuth. Start with one person and something they should be able to accomplish.

Use this repository as a template. Give your agent [the setup prompt](SETUP.md) and an idea. Include any references you want considered. Ask for a build in the same message if you're ready.

## Base stack

Factory ships one opinionated base stack documented in [docs/stack.md](docs/stack.md) with shared versions in root `package.json` (`workspaces.catalog`)—no profile picker. Pull what the product needs via `"catalog:"` across `apps/*`, `packages/*` and `infra/*`:

- **Runtime & workspaces** — Bun, Bun workspaces, strict TypeScript 7, Effect 4 (`effect/Schema`, `effect/rpc`, `effect/http-api`, `@effect/sql-pg`, `@effect/sql-sqlite-bun`, `@effect/sql-sqlite-do`), Drizzle + PGlite
- **Web & desktop** — React + React Compiler, Vite, Tailwind v4, Base UI, TanStack Router, TanStack DB (default for instant local-first UX) + TanStack Query (fallback), LegendList, Tiptap, Electron + `electron-vite` + `electron-builder`
- **Cloud, IaC & auth** — Effect-native Alchemy v2 (`@alchemy.run/cloudflare`, `@alchemy.run/planetscale`, `@alchemy.run/drizzle`), Cloudflare Workers/Durable Objects/R2/Queues/Workflows/AI Gateway/Flagship + `cf` CLI (never `wrangler`), PlanetScale via Cloudflare Hyperdrive, and OpenAuth (`@openauthjs/openauth` Worker + KV, Google + email/password/code; see [docs/auth.md](docs/auth.md); no Clerk, no Better Auth; mobile is left out for now)
- **Observability & analytics** — PostHog, Sentry (`@sentry/react`, `@sentry/electron`, `@sentry/cloudflare`), Cloudflare Workers Observability (Logs & Traces), and `@effect/opentelemetry`
- **Lint & checks** — `@effect/tsgo`, type-aware Oxlint (`effecttsgo`, React, Unicorn, plus [packages/oxlint-plugin](packages/oxlint-plugin/index.ts)), Oxfmt, Knip, `ast-grep` and Vitest (`@effect/vitest`)

## Start with the full skill library

[Factory's skills](.agents/skills) cover the following tasks. Each directory has a SKILL.md entry point and keeps any deeper references beside it.

- **Product** — discovery, design and performance
- **Engineering** — Effect, debugging, test selection, unit testing and pull requests
- **Product surfaces** — browser, component and desktop testing, focus, accessibility and right-to-left layouts
- **Data and AI** — database and multiplayer testing, agent testing and AI evaluations
- **Operating the project** — test-app, debug-app and feature recordings

After discovery, the [setup prompt](SETUP.md) directs the agent to [trim irrelevant skills, examples, docs and tooling](SETUP.md#simplify-the-project-copy) in your new project when you ask it to build. The template keeps the full set. To recover a skill later, copy its whole directory from Factory and review its local links.

## Start manually

With [Bun](https://bun.sh) installed, run these from your new copy. Install the locked toolchain once. No credentials needed.

```sh
bun install --frozen-lockfile
bun run start --name "Field Notes"
```

`start` creates PROJECT.md once and protects existing edits.

## Find guidance

- [Agent instructions](AGENTS.md) (`CLAUDE.md` points here) and [principles](PRINCIPLES.md)
- [Product and milestones](docs/product.md), [design](docs/design.md) and [economics](docs/business.md)
- [Base stack](docs/stack.md), [engineering](docs/engineering.md), [testing](docs/testing.md), [evaluation](docs/evaluation.md) and [upstream attributions](UPSTREAM.md)

## Check your work

`bun run check` runs strict TypeScript with Effect diagnostics, type-aware Oxlint (including `packages/oxlint-plugin`), structural checks, Oxfmt in check mode, Knip, markdown link validation, Vitest tests and `ast-grep` rule tests. The same command runs in CI alongside the shared-state example checks. It leaves source files untouched.

- Run `bun run test` or `bunx vitest run <file>` for quick feedback. Use `@effect/vitest` and `effect/testing` for controlled services. See the [CLI test](scripts/plan.test.ts) and [Oxlint plugin tests](packages/oxlint-plugin/plugin.test.ts).
- Run `bun run lint:changed` for staged, unstaged and untracked TypeScript files. Pass a base such as `bun run lint:changed origin/main` to include branch changes since the merge base.
- Run `bun run knip` for unused files, dependencies and unresolved imports. Register dynamic entry points in [knip.json](knip.json) before acting on a report.
- Use `bun run lint:types` for [Oxlint, Effect and custom rules](.oxlintrc.json). Run `bun run lint:patterns` for `ast-grep` structural checks and `bun run test:rules` for rule fixtures.
- Run `bun run format` to format TypeScript source. Run `bun run typecheck`, `bun run lint` or `bun run format:check` individually to investigate a failure.

The [golden example (`examples/field-notes`)](examples/field-notes/GUIDE.md) exercises the whole base stack end to end and runs a 4-layer automated evaluation (`bun run evaluate` in `examples/field-notes`, including 8 isolated mutation probes, instant-UX latency checks, bundle budgets, and catalog-drift checks). The [shared-state example](examples/shared-state/GUIDE.md) remains as a focused concurrency fixture. Both have independent installs and are verified by CI.

See [docs/evaluation.md](docs/evaluation.md) for testing stack/rule changes against the golden example, and use the [optional comparison exercise](docs/experiments.md) when changing agent guidance.
