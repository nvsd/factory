import { Console, Effect, Schema } from "effect"
import { parseArgs } from "node:util"
import { writeFile } from "node:fs/promises"
import catalog from "../profiles.json"
import { brief, compare, Profiles } from "./plan.ts"

export const main = Effect.fnUntraced(function* (args: string[]) {
  const { values } = yield* Effect.try({
    try: () =>
      parseArgs({
        args,
        options: { name: { type: "string" }, profile: { type: "string" }, list: { type: "boolean" } }
      }),
    catch: String
  })
  if (values.list) {
    const profiles = yield* Schema.decodeEffect(Profiles)(catalog)
    if (values.profile !== undefined) return yield* Console.log(yield* compare(values.profile, profiles))
    for (const [key, entry] of Object.entries(profiles)) yield* Console.log(key.padEnd(12), entry.title)
    return
  }

  if (values.profile !== undefined)
    return yield* Effect.fail("Use bun run profiles --profile web,api to compare libraries.")
  const document = yield* brief(values.name)
  // Exclusive creation preserves an existing brief even if two agents start together.
  yield* Effect.tryPromise({
    try: () => writeFile("PROJECT.md", document, { flag: "wx" }),
    catch: (error) =>
      error instanceof Error && "code" in error && error.code === "EEXIST"
        ? "PROJECT.md already exists. Review it in place."
        : String(error)
  })
  yield* Console.log("Created PROJECT.md. Describe the first useful experience in your brief.")
})

if (import.meta.main)
  await Effect.runPromise(
    main(Bun.argv.slice(2)).pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          console.error(String(error))
          process.exitCode = 1
        })
      )
    )
  )
