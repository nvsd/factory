import { expect, test } from "bun:test"
import { Effect } from "effect"
import { openStore } from "./store.ts"

const edit = { id: "1", revision: 0, title: "Friday" }

test("lost acknowledgement after a second writer never rewinds state", () =>
  Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const store = yield* openStore()
    expect((yield* store.rename("a", edit)).kind).toBe("applied")
    expect((yield* store.rename("b", { ...edit, title: "Saturday" })).kind).toBe("conflict")
    expect((yield* store.rename("b", { ...edit, revision: 1, title: "Saturday" })).kind).toBe("applied")
    expect(yield* store.rename("a", edit)).toEqual({
      kind: "replayed", committed: 1, current: { title: "Saturday", revision: 2 }
    })
    expect(yield* store.read).toEqual({ title: "Saturday", revision: 2 })
  }))))

test("bad input and changed replays cannot mutate committed state", () =>
  Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const store = yield* openStore()
    expect((yield* store.rename("a", { ...edit, title: " " })).kind).toBe("invalid")
    const result = yield* store.rename("a", edit)
    if (result.kind !== "applied") throw Error("Initial edit failed")
    Object.assign(result.current, { title: "Client mutation" })
    expect((yield* store.rename("a", { ...edit, title: "Sunday" })).kind).toBe("reused")
    expect(yield* store.read).toEqual({ title: "Friday", revision: 1 })
  }))))

test("IDs belong to actors and normalized requests retain their original version", () =>
  Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const store = yield* openStore()
    expect((yield* store.rename("a", { ...edit, title: "x".repeat(101) })).kind).toBe("invalid")
    expect((yield* store.rename("a", edit)).kind).toBe("applied")
    expect((yield* store.rename("a", { ...edit, revision: 1 })).kind).toBe("reused")
    expect((yield* store.rename("b", edit)).kind).toBe("conflict")
    expect((yield* store.rename("b", { ...edit, revision: 1 })).kind).toBe("applied")
    expect((yield* store.rename("a", { ...edit, title: " Friday " })).kind).toBe("replayed")
  }))))
