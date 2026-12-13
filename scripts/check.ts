import { $ } from "bun"
import { Console, Effect } from "effect"
import { stat } from "node:fs/promises"
import { dirname, resolve } from "node:path"

const exists = (path: string) =>
  Effect.tryPromise({
    try: () => stat(path).then(() => true),
    catch: () => false
  }).pipe(Effect.orElseSucceed(() => false))

const check = Effect.gen(function* () {
  const claude = yield* Effect.tryPromise({
    try: () => Bun.file("CLAUDE.md").text(),
    catch: String
  })
  if (claude.trim() !== "@AGENTS.md") return yield* Effect.fail("CLAUDE.md must point to @AGENTS.md")

  const output = yield* Effect.tryPromise({
    try: () => $`git ls-files -z --cached --others --exclude-standard '*.md'`.text(),
    catch: String
  })
  const files = [...new Set(output.split("\0").filter(Boolean))]
  let checked = 0
  for (const path of files) {
    if (!(yield* exists(path))) continue
    checked++
    const body = yield* Effect.tryPromise({
      try: () => Bun.file(path).text(),
      catch: String
    })
    if (!body.trim()) return yield* Effect.fail("Empty document " + path)
    for (const [, link] of body.matchAll(/\]\(([^)]+)\)/g)) {
      if (!link || /^(https?:|#)/.test(link)) continue
      const target = resolve(dirname(path), link.split("#")[0] ?? "")
      if (!(yield* exists(target))) return yield* Effect.fail(`${path} links to missing path ${link}`)
    }
  }
  yield* Console.log("Checked", checked, "markdown files")
})

await Effect.runPromise(
  check.pipe(
    Effect.catch((error) =>
      Effect.sync(() => {
        console.error(error)
        process.exitCode = 1
      })
    )
  )
)
