import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import catalog from "../profiles.json"
import { brief, compare } from "./plan.js"

test("profiles compose once and reject unknown choices", () => {
  const result = compare("web, shared,web", catalog)
  expect(result.split("### ").length).toBe(3)
  expect(result).toContain(catalog.shared.proof)
  expect(() => compare("constructor", catalog)).toThrow()
  expect(() => brief(" ")).toThrow()
})
test("discovery is independent of engineering profiles", () => {
  const text = brief("Demo")
  expect(text).toContain("## Outcomes")
  expect(text).toContain("FEATURES.md")
  expect(text).not.toContain("Candidate libraries")
  for (const profile of Object.values(catalog)) {
    expect(text).not.toContain(profile.choice)
  }
  expect(() => compare("existing", catalog)).toThrow()
})

test("running the CLI twice preserves user edits", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "factory-"))
  try {
    const run = () => Bun.spawnSync([process.execPath, join(import.meta.dir,"start.js"), "--name","Demo"], { cwd })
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
