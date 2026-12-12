import { mkdtempSync, rmSync } from "node:fs"
import assert from "node:assert/strict"

// Seed known semantic defects in an isolated copy. A broken runner is never a kill.
const source = await Bun.file("example/store.js").text()
const defects = [
  ["receipt ownership", "receipt.get(actor, id)", 'receipt.get("a", id)'],
  ["replay acknowledgement", 'kind: "replayed"', 'kind: "applied"'],
  ["changed payload", "prior.title !== title", "false"],
  ["lost update", "revision !== current.revision", "false"],
  ["input bound", "length > 100", "length > 101"]
]
const dir = mkdtempSync(".mutants-")
try {
  for (const test of ["model.test.js", "store.test.js"])
    await Bun.write(dir + "/" + test, Bun.file("example/" + test))
  for (const [name, before, after] of [["baseline"], ...defects]) {
    if (before) assert.equal(source.split(before).length, 2, "Update mutation " + name)
    await Bun.write(dir + "/store.js", before ? source.replace(before, after) : source)
    const run = Bun.spawnSync([process.execPath, "test"], { cwd: dir, timeout: 45000 })
    const output = run.stderr.toString() + run.stdout.toString()
    if (!/\b[1-9]\d* pass/.test(output) || run.exitCode !== (before ? 1 : 0) ||
        (before && !output.includes("(fail)"))) throw Error(name + " survived or test failed to run\n" + output)
    console.log(name, before ? "detected" : "passed")
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
