import { Effect } from "effect"
import { mkdtempSync, rmSync } from "node:fs"
import assert from "node:assert/strict"

// Seed known semantic defects in an isolated copy. A broken runner is never a kill.
const defects: [string, string, string][] = [
  ["receipt ownership", "receipt.get(actor, id)", 'receipt.get("a", id)'],
  ["replay acknowledgement", 'kind: "replayed"', 'kind: "applied"'],
  ["changed payload", "prior.title !== title", "false"],
  ["lost update", "revision !== current.revision", "false"],
  ["input bound", "length > 100", "length > 101"]
]

const mutate = Effect.gen(function* () {
  const source = yield* Effect.tryPromise(() => Bun.file("store.ts").text())
  const dir = yield* Effect.acquireRelease(
    Effect.sync(() => mkdtempSync(".mutants-")),
    dir => Effect.sync(() => rmSync(dir, { recursive: true, force: true }))
  )
  for (const file of ["contract.ts", "model.test.ts", "store.test.ts"])
    yield* Effect.tryPromise(() => Bun.write(dir + "/" + file, Bun.file(file)))
  const cases: [string, string, string][] = [["baseline", "", ""], ...defects]
  for (const [name, before, after] of cases) {
    if (before) assert.equal(source.split(before).length, 2, "Update mutation " + name)
    const variant = before ? source.replace(before, after) : source
    yield* Effect.tryPromise(() => Bun.write(dir + "/store.ts", variant))
    const run = Bun.spawnSync([process.execPath, "test"], { cwd: dir, timeout: 45000 })
    const output = run.stderr.toString() + run.stdout.toString()
    if (!/\b[1-9]\d* pass/.test(output) || run.exitCode !== (before ? 1 : 0) ||
        (before && !output.includes("(fail)"))) throw Error(name + " survived or test failed to run\n" + output)
    console.log(name, before ? "detected" : "passed")
  }
})

await Effect.runPromise(Effect.scoped(mutate))
