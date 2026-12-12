import { Effect, Exit } from "effect"
import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import catalog from "../profiles.json"
import { brief, compare } from "./plan.ts"

test("profiles compose once and reject unknown choices", () => {
  const result = Effect.runSync(compare("web, shared,web", catalog))
  expect(result.split("### ").length).toBe(3)
  expect(result).toContain(catalog.shared.proof)
  expect(Exit.isFailure(Effect.runSyncExit(compare("constructor", catalog)))).toBe(true)
  expect(Exit.isFailure(Effect.runSyncExit(brief(" ")))).toBe(true)
})
test("discovery is independent of engineering profiles", () => {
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
    const run = () => Bun.spawnSync([process.execPath, join(import.meta.dir,"start.ts"), "--name","Demo"], { cwd })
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
