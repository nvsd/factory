import { expect, test } from "bun:test"
import { createStore } from "./store.js"

const edit = { id: "1", revision: 0, title: "Friday" }
test("lost acknowledgement after a second writer never rewinds state", () => {
  const store = createStore()
  expect(store.rename("a", edit).kind).toBe("applied")
  expect(store.rename("b", { ...edit, title: "Saturday" }).kind).toBe("conflict")
  expect(store.rename("b", { ...edit, revision: 1, title: "Saturday" }).kind).toBe("applied")
  expect(store.rename("a", edit)).toEqual({
    kind: "replayed", committed: 1, current: { title: "Saturday", revision: 2 }
  })
  expect(store.read()).toEqual({ title: "Saturday", revision: 2 })
})
test("bad input and changed replays cannot mutate committed state", () => {
  const store = createStore()
  expect(store.rename("a", { ...edit, title: " " }).kind).toBe("invalid")
  const result = store.rename("a", edit)
  result.current.title = "Client mutation"
  expect(store.rename("a", { ...edit, title: "Sunday" }).kind).toBe("reused")
  expect(store.read()).toEqual({ title: "Friday", revision: 1 })
})

test("IDs belong to actors and normalized requests retain their original version", () => {
  const store = createStore()
  try {
    expect(store.rename("a", { ...edit, title: "x".repeat(101) }).kind).toBe("invalid")
    expect(store.rename("a", edit).kind).toBe("applied")
    expect(store.rename("a", { ...edit, revision: 1 }).kind).toBe("reused")
    expect(store.rename("b", edit).kind).toBe("conflict")
    expect(store.rename("b", { ...edit, revision: 1 }).kind).toBe("applied")
    expect(store.rename("a", { ...edit, title: " Friday " }).kind).toBe("replayed")
  } finally {
    store.close()
  }
})
