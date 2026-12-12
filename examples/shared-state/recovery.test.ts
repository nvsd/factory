import { expect, test } from "bun:test"
import { Effect } from "effect"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { openStore } from "./store.ts"

const database = Effect.acquireRelease(
  Effect.sync(() => mkdtempSync(join(tmpdir(), "factory-"))),
  dir => Effect.sync(() => rmSync(dir, { recursive: true, force: true }))
).pipe(Effect.map(dir => join(dir, "item.sqlite")))
const worker = join(import.meta.dir, "worker.ts")

test("another process can recover an edit and its receipt after abrupt exit", () =>
  Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const file = yield* database
    const child = Bun.spawnSync([process.execPath, worker, file, "a", "crash"])
    expect(child.signalCode).toBe("SIGKILL")
    const store = yield* openStore(file)
    expect(yield* store.read).toEqual({ title: "Friday", revision: 1 })
    expect((yield* store.rename("a", { id: "1", revision: 0, title: "Friday" })).kind).toBe("replayed")
  }))))

test("two processes competing for revision zero commit only once", () =>
  Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const file = yield* database
    const store = yield* openStore(file)
    const children = ["a", "b"].map(actor => Bun.spawn([process.execPath, worker, file, actor],
      { stdin: "pipe", stdout: "pipe", stderr: "inherit" }))
    const streams = children.map(child => child.stdout.pipeThrough(new TextDecoderStream()).getReader())
    const read = Effect.promise(() => Promise.all(streams.map(reader => reader.read())))
    try {
      expect((yield* read).map(row => row.value)).toEqual(["ready\n", "ready\n"])
    } finally {
      for (const child of children) child.stdin.end()
    }
    const results = yield* read
    expect(yield* Effect.promise(() => Promise.all(children.map(child => child.exited)))).toEqual([0, 0])
    expect(results.map(row => row.value).sort()).toEqual(["applied\n", "conflict\n"])
    expect((yield* store.read).revision).toBe(1)
  }))))
