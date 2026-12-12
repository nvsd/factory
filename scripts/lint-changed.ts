import { $ } from "bun"
import { Console, Effect } from "effect"

const lint = Effect.gen(function* () {
  const arg = Bun.argv[2]
  const head = yield* Effect.tryPromise({
    try: () => $`git rev-parse --verify -q HEAD`.quiet().nothrow(),
    catch: String
  })
  let tracked = ""
  if (head.exitCode === 0) {
    const ref = arg ?? "HEAD"
    const mergeBase = yield* Effect.tryPromise({
      try: () => $`git merge-base -- HEAD ${ref}`.quiet().nothrow(),
      catch: String
    })
    if (mergeBase.exitCode !== 0) return yield* Effect.fail(`Could not resolve git ref: ${ref}`)
    tracked = yield* Effect.tryPromise({
      try: () => $`git diff --name-only -z --diff-filter=ACMRT ${mergeBase.text().trim()} --`.text(),
      catch: String
    })
  } else if (arg) {
    return yield* Effect.fail(`Cannot compare against ${arg} before the first commit`)
  }
  const untracked = yield* Effect.tryPromise({
    try: () => $`git ls-files -z --others --exclude-standard`.text(),
    catch: String
  })
  const files = [...new Set((tracked + untracked).split("\0"))]
    .filter((file) => /\.tsx?$/.test(file) && !/^(examples\/shared-state|dist|coverage)\//.test(file))
    .map((file) => "./" + file)

  if (!files.length) return yield* Console.log("No changed TypeScript files")
  for (const script of ["lint:types", "lint:patterns"]) {
    const result = yield* Effect.tryPromise({
      try: () => $`bun run ${script} ${files}`.nothrow(),
      catch: String
    })
    if (result.exitCode !== 0) {
      process.exitCode = result.exitCode
      return
    }
  }
})

await Effect.runPromise(
  lint.pipe(
    Effect.catch((error) =>
      Effect.sync(() => {
        console.error(error)
        process.exitCode = 1
      })
    )
  )
)
