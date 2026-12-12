import { Effect } from "effect"
import type { Edit, Title } from "./contract.ts"
import { test } from "bun:test"
import { deepStrictEqual } from "node:assert"
import fc from "fast-check"
import { openStore } from "./store.ts"

// The reference model keeps only the accepted history. Delivery order is arbitrary.
const message = fc.record({
  actor: fc.constantFrom("a", "b"),
  id: fc.constantFrom("1", "2", "3"),
  title: fc.constantFrom("Fri", " Fri ", "Sat", "", " ".repeat(3), "x".repeat(101)),
  version: fc.constantFrom("latest" as const, 0, 1, 2, -1)
})

type Entry = { actor: string; id: string; title: string }
function deliver(history: Entry[], { actor, id, title, revision }: typeof Edit.Type & Entry):
  { kind: string; committed?: number; current?: typeof Title.Type } {
  if (!title || title.length > 100 || revision < 0) return { kind: "invalid" }
  const index = history.findIndex(e => e.actor === actor && e.id === id)
  if (index !== -1) {
    if (index !== revision || history[index].title !== title) return { kind: "reused" }
    return { kind: "replayed", committed: index + 1 }
  }
  if (revision !== history.length) return { kind: "conflict" }
  history.push({ actor, id, title })
  return { kind: "applied" }
}

test("duplicate, stale and reordered deliveries agree with accepted history", () => {
  const seed = Number(process.env.FC_SEED ?? 1729)
  const numRuns = Number(process.env.FC_RUNS ?? 200)
  if (!Number.isInteger(seed) || !Number.isSafeInteger(numRuns) || numRuns < 1) throw Error("Invalid generator settings")
  fc.assert(fc.property(fc.array(message, { minLength: 1, maxLength: 50 }), events =>
    Effect.runSync(Effect.scoped(Effect.gen(function* () {
      const store = yield* openStore()
      const history: Entry[] = []
      for (const event of events) {
        const { actor, title, version } = event
        const revision = version === "latest" ? history.length : version
        const input = { ...event, revision }
        const expected = deliver(history, { ...input, title: title.trim() })
        const current = { title: history.at(-1)?.title ?? "Untitled", revision: history.length }
        if (["replayed", "applied", "conflict"].includes(expected.kind)) expected.current = current
        deepStrictEqual(yield* store.rename(actor, input), expected)
        deepStrictEqual(yield* store.read, current)
      }
    })))), { seed, numRuns, path: process.env.FC_PATH ?? "" })
}, 30000)
