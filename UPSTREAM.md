# Upstream attributions

Factory borrows open-source rules and patterns under their respective licenses and adapts them for Bun, strict TypeScript and Effect.

## Oxlint plugin (`packages/oxlint-plugin`) and `.oxlintrc.json`

- **[pingdotgg/t3code](https://github.com/pingdotgg/t3code)** (MIT License, Copyright (c) 2026 T3 Tools Inc.) — base stack conventions, `.oxlintrc.json` curated rule configuration and the custom Oxlint rules in `packages/oxlint-plugin`.
  - Renamed plugin namespace from `t3code` to `factory`.
  - Extended `no-real-time-wait-in-tests` to report `Bun.sleep` and `Bun.sleepSync`.
  - Extended `no-mock-soup-in-tests` to report `mock.module` from `bun:test`.
  - Omitted product-specific T3 Code rules (mobile, RPC permission atoms, MCP registration and shadcn UI recipes).
- **[mpsuesser/enfect](https://github.com/mpsuesser/enfect)** (MIT License) — `prefer-redacted-config` rule (via `t3code`).
- **[K-Mistele/anti-slop](https://github.com/K-Mistele/anti-slop)** and **cevr/effect-oxlint** (MIT License) — `no-unbounded-retry` and `require-error-cause` (`require-cause-when-narrowing`) rules (via `t3code`).

## Workflow and testing conventions

- **[anomalyco/opencode](https://github.com/anomalyco/opencode)** (MIT License) — changed-file lint flow, Bun workspace conventions and test isolation guidance.
