import { Effect, Schema } from "effect"

export const Profiles = Schema.Record(
  Schema.String,
  Schema.Struct({
    title: Schema.NonEmptyString,
    choice: Schema.NonEmptyString,
    packages: Schema.Array(Schema.NonEmptyString),
    proof: Schema.NonEmptyString
  })
)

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

export const compare = Effect.fnUntraced(function* (selection: string, catalog: typeof Profiles.Type) {
  const lines: string[] = []
  const keys = [...new Set(selection.split(",").map((s) => s.trim()))]
  for (const key of keys) {
    if (!Object.hasOwn(catalog, key))
      return yield* Effect.fail("Unknown profile: " + key + ". Run bun run profiles.")
    const { title, choice, packages, proof } = catalog[key]
    lines.push("", "### " + title, "", choice)
    if (packages.length) lines.push("", "Packages " + packages.map((p) => "`" + p + "`").join(", ") + ".")
    lines.push("", "**Proof** " + proof)
  }
  return lines.join("\n").trim()
})
