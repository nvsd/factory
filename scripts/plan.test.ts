import { expect, it } from "@effect/vitest"
import { Effect, Exit } from "effect"
import { TestConsole } from "effect/testing"
import { spawnSync } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { brief } from "./plan.ts"
import { main } from "./start.ts"

it.effect("brief validates input and stays focused on outcomes", () =>
  Effect.gen(function* () {
    expect(Exit.isFailure(yield* Effect.exit(brief(" ")))).toBe(true)
    expect(Exit.isFailure(yield* Effect.exit(brief("Line 1\nLine 2")))).toBe(true)
    const text = yield* brief("Demo")
    expect(text).toContain("# Demo")
    expect(text).toContain("## Outcomes")
    expect(text).toContain("## First demo")
  })
)

it.effect("main reports guidance through Console when creating a brief", () =>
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

it("running the CLI twice preserves user edits", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "factory-"))
  try {
    const run = () => spawnSync("bun", [join(import.meta.dirname, "start.ts"), "--name", "Demo"], { cwd })
    expect(run().status).toBe(0)
    const path = join(cwd, "PROJECT.md")
    expect(await readFile(path, "utf8")).toContain("# Demo")
    await writeFile(path, "Keep my edits")
    expect(run().status).toBe(1)
    expect(await readFile(path, "utf8")).toBe("Keep my edits")
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
})
