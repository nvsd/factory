import { Effect } from "effect"
import { openStore } from "./store.ts"
import assert from "node:assert/strict"

const bench = Effect.gen(function* () {
  const start = performance.now()
  const store = yield* openStore()
  const openMs = performance.now() - start
  const samples: number[] = []
  for (let revision = 0; revision < 1000; revision++) {
    const request = { revision, id: String(revision), title: "Friday" }
    const t = performance.now()
    const first = yield* store.rename("a", request)
    const retry = yield* store.rename("a", request)
    samples.push(performance.now() - t)
    assert.equal(first.kind, "applied")
    assert.equal(retry.kind, "replayed")
  }
  samples.sort((a,b) => a-b)
  const p95Ms = samples[949]
  console.log(JSON.stringify({ workload: "memory write + replay", openMs, p95Ms,
    p50Ms: samples[499], rssBytes: process.memoryUsage().rss, count: samples.length }))
  assert.ok(p95Ms <= 10, "Write and replay exceeded the 10 ms smoke budget")
})

Effect.runSync(Effect.scoped(bench))
