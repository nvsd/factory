import { Effect } from "effect"

export const brief = Effect.fnUntraced(function* (name?: string) {
  if (!name?.trim() || /[\r\n]/.test(name)) return yield* Effect.fail("Provide a single-line --name")
  return [
    "# " + name.trim(),
    "",
    "## Experience",
    "",
    "Who needs this? What should feel easier?",
    "",
    "## Outcomes",
    "",
    "What can they accomplish? Separate confirmed needs from assumptions.",
    "",
    "## First demo",
    "",
    "Describe one complete workflow and what makes it distinctive.",
    ""
  ].join("\n")
})
