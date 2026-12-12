# Upstream attribution

The general-purpose Oxlint rules in this package are adapted from [`pingdotgg/t3code`](https://github.com/pingdotgg/t3code/tree/main/oxlint-plugin-t3code) (MIT License, Copyright (c) 2026 T3 Tools Inc.).

## Local adaptations

- Plugin namespace renamed from `t3code` to `factory` for starter projects.
- `no-real-time-wait-in-tests` also reports `Bun.sleep` and `Bun.sleepSync`.
- `no-mock-soup-in-tests` also reports `mock.module` from `bun:test`.
- Product-specific T3 Code rules (mobile, RPC permission atoms, MCP registration, shadcn UI recipes) were omitted.
