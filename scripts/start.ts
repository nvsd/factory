import { Console, Effect } from "effect"
import { writeFile } from "node:fs/promises"
import { parseArgs } from "node:util"
import { brief } from "./plan.ts"

export const main = Effect.fnUntraced(function* (args: string[]) {
  const { values } = yield* Effect.try({
    try: () => parseArgs({ args, options: { name: { type: "string" } } }),
    catch: String
  })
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
          console.error(error)
          process.exitCode = 1
        })
      )
    )
  )
