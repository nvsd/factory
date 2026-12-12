import { $ } from "bun"
import { Console, Effect } from "effect"

const lint = Effect.gen(function* () {
  const ref = Bun.argv[2] ?? "HEAD"
  const base = yield* Effect.tryPromise(() => $`git merge-base -- HEAD ${ref}`.text())
  const tracked = yield* Effect.tryPromise(() =>
    $`git diff --name-only -z --diff-filter=ACMRT ${base.trim()} --`.text()
  )
  const untracked = yield* Effect.tryPromise(() => $`git ls-files -z --others --exclude-standard`.text())
  const files = [...new Set((tracked + untracked).split("\0"))]
    .filter((file) => /\.tsx?$/.test(file) && !/^(examples\/shared-state|dist|coverage)\//.test(file))
    .map((file) => "./" + file)

  if (!files.length) return yield* Console.log("No changed TypeScript files")
  for (const script of ["lint:types", "lint:patterns"]) {
    const result = yield* Effect.tryPromise(() => import { $ } from "bun"
import { Console, Effect } from "effect"

const lint = Effect.gen(function* () {
  const ref = Bun.argv[2] ?? "HEAD"
  const base = yield* Effect.tryPromise(() => $`git merge-base -- HEAD ${ref}`.text())
  const tracked = yield* Effect.tryPromise(() =>
    $`git diff --name-only -z --diff-filter=ACMRT ${base.trim()} --`.text()
  )
  const untracked = yield* Effect.tryPromise(() => $`git ls-files -z --others --exclude-standard`.text())
  const files = [...new Set((tracked + untracked).split("\0"))]
    .filter((file) => /\.tsx?$/.test(file) && !/^(examples\/shared-state|dist|coverage)\//.test(file))
    .map((file) => "./" + file)

  if (!files.length) return yield* Console.log("No changed TypeScript files")
bun run ${script} ${files}`.nothrow())
    if (result.exitCode !== 0) {
      process.exitCode = result.exitCode
      return
    }
  }
})

await Effect.runPromise(lint)
