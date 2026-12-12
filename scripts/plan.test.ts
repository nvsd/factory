import { expect, test } from "bun:test"
import { Effect, Exit } from "effect"
import { TestConsole } from "effect/testing"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { brief } from "./plan.ts"
import { main } from "./start.ts"

test("brief validates input and stays focused on outcomes", () => {
  expect(Exit.isFailure(Effect.runSyncExit(brief(" ")))).toBe(true)
  expect(Exit.isFailure(Effect.runSyncExit(brief("Line 1\nLine 2")))).toBe(true)
  const text = Effect.runSync(brief("Demo"))
  expect(text).toContain("# Demo")
  expect(text).toContain("## Outcomes")
  expect(text).toContain("## First demo")
})

test("main reports guidance through Console when creating a brief", () =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const previous = process.cwd()
        const cwd = yield* Effect.acquireRelease(
          Effect.tryPromise({
            try: () => mkdtemp(join(tmpdir(), "factory-")),
            catch: String
          }),
          (dir) =>
            Effect.sync(() => process.chdir(previous)).pipe(
              Effect.andThen(Effect.promise(() => rm(dir, { recursive: true, force: true })))
            )
        )
        process.chdir(cwd)
        yield* main(["--name", "Demo"])
        const output = (yield* TestConsole.logLines).join("\n")
        expect(output).toContain("Created PROJECT.md")
        expect(Exit.isFailure(yield* Effect.exit(main(["--name", "Demo"])))).toBe(true)
      }).pipe(Effect.provide(TestConsole.layer))
    )
  ))

test("running the CLI twice preserves user edits", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "factory-"))
  try {
    const run = () =>
      Bun.spawnSync([process.execPath, join(import.meta.dir, "start.ts"), "--name", "Demo"], { cwd })
    expect(run().exitCode).toBe(0)
    const path = join(cwd, "PROJECT.md")
    expect(await Bun.file(path).text()).toContain("# Demo")
    await Bun.write(path, "Keep my edits")
    expect(run().exitCode).toBe(1)
    expect(await Bun.file(path).text()).toBe("Keep my edits")
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
})
