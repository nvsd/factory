import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import catalog from "../profiles.json"
import { plan } from "./plan.js"

test("profiles compose once and reject unknown choices", () => {
  const result = plan("Demo", "web, shared,web", catalog)
  expect(result.split("### ").length).toBe(3)
  expect(result).toContain(catalog.shared.proof)
  expect(() => plan("Demo", "constructor", catalog)).toThrow()
  expect(() => plan(" ", "web", catalog)).toThrow()
})
test("running the CLI twice preserves user edits", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "factory-"))
  try {
    const run = () => Bun.spawnSync([process.execPath, join(import.meta.dir,"start.js"), "--name","Demo","--profile","existing"], { cwd })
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
