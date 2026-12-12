---
name: debug-app
description: "Locate evidence in the current project's runtime, trace a broken workflow across processes and diagnose development-only failures."
---

# Trace this project's runtime

Identify the running revision, actor, service and data owner. Follow one operation from input to observable result using available logs, traces or a debugger. Inspect a neighboring successful operation. Capture the earliest differing value with sensitive fields removed.

## Factory before a product exists

For a profile issue, run `bun run profiles --profile property,browser` and compare the selected package names with profiles.json. Run `bun test ./scripts/plan.test.ts -t "profile selection"` to isolate the real command handler using TestConsole. If only the CLI fails, check working directory, argument forwarding and process exit.

For a failed development check, run the specific failing command from package.json. Keep the first diagnostic. A passing changed-file check covers only its selected files. Use `bun run check` for the full starter.

## When the runtime changes

Replace the starter notes with verified process names, log locations, how to correlate one request, and a safe way to reproduce the project's most common failure. Retain only techniques that apply. Use [boundary diagnosis](references/boundaries.md) when a status and its effect disagree. Keep logs, heap dumps and credentials out of source control.
