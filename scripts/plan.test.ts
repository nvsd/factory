import { Effect, Exit } from "effect"
import { TestConsole } from "effect/testing"
import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import catalog from "../profiles.json"
import { brief, compare } from "./plan.ts"
import { main } from "./start.ts"

test("profile selection deduplicates requests and excludes unrelated tools", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      yield* main(["--list", "--profile", "property, browser,property"])
      const output = (yield* TestConsole.logLines).join("\n")
      expect(output.match(/fast-check@/g)).toHaveLength(1)
      expect(output).toContain("@playwright/test@")
      expect(output).not.toContain("happy-dom@")
      expect(Exit.isFailure(yield* Effect.exit(main(["--list", "--profile", "constructor"])))).toBe(true)
    }).pipe(Effect.provide(TestConsole.layer))
  ))

test("discovery is independent of engineering profiles", () => {
  expect(Exit.isFailure(Effect.runSyncExit(brief(" ")))).toBe(true)
  const text = Effect.runSync(brief("Demo"))
  expect(text).toContain("## Outcomes")
  expect(text).not.toContain("Candidate libraries")
  for (const profile of Object.values(catalog)) {
    expect(text).not.toContain(profile.choice)
  }
  expect(Exit.isFailure(Effect.runSyncExit(compare("existing", catalog)))).toBe(true)
})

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
