import { expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createStore } from "./store.js"

test("another process can recover an edit and its receipt after abrupt exit", () => {
  const dir = mkdtempSync(join(tmpdir(), "factory-"))
  const file = join(dir, "item.sqlite")
  const edit = { id: "1", revision: 0, title: "Friday" }
  try {
    const child = Bun.spawnSync([process.execPath, "-e", `
      import { createStore } from "./example/store.js"
      const store = createStore(${JSON.stringify(file)})
      if (store.rename("a", ${JSON.stringify(edit)}).kind !== "applied") process.exit(1)
      process.kill(process.pid, "SIGKILL")
    `])
    expect(child.signalCode).toBe("SIGKILL")
    const store = createStore(file)
    try {
      expect(store.read()).toEqual({ title: "Friday", revision: 1 })
      expect(store.rename("a", edit).kind).toBe("replayed")
    } finally {
      store.close?.()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("two processes competing for revision zero commit only once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "factory-"))
  const file = join(dir, "item.sqlite")
  const store = createStore(file)
  try {
    const children = ["a", "b"].map(actor => Bun.spawn([process.execPath, "-e", `
      import { createStore } from "./example/store.js"
      const db = createStore(process.argv[1])
      const actor = process.argv[2]
      console.log("ready")
      await Bun.stdin.text()
      console.log(db.rename(actor, { id: "1", title: actor, revision: 0 }).kind)
      db.close()
    `, file, actor], { stdin: "pipe", stdout: "pipe", stderr: "inherit" }))
    const streams = children.map(child => child.stdout.pipeThrough(new TextDecoderStream()).getReader())
    try {
      const ready = await Promise.all(streams.map(reader => reader.read()))
      expect(ready.map(row => row.value)).toEqual(["ready\n", "ready\n"])
    } finally {
      for (const child of children) child.stdin.end()
    }
    const results = await Promise.all(streams.map(reader => reader.read()))
    expect(await Promise.all(children.map(child => child.exited))).toEqual([0, 0])
    expect(results.map(row => row.value).sort()).toEqual(["applied\n", "conflict\n"])
    expect(store.read().revision).toBe(1)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
