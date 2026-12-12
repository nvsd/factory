import type { Note } from "@field-notes/contracts"
import { QueryClient } from "@tanstack/react-query"
import { Bench } from "tinybench"
import { createNotesCollection, type NotesTransport } from "./notesCollection.ts"

function percentile(sorted: ReadonlyArray<number>, p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  return sorted[idx] ?? 0
}

function roundMs(value: number): number {
  return Math.round(value * 1000) / 1000
}

async function main() {
  const remote = new Map<string, Note>()
  const transport: NotesTransport = {
    list: async () => [...remote.values()],
    create: async (note) => {
      remote.set(note.id, note)
    },
    update: async (note) => {
      remote.set(note.id, note)
    },
    search: async (query) => ({ query, total: 0, matches: [] })
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const collection = createNotesCollection(queryClient, transport)
  await collection.preload()

  // Warmup + tinybench throughput check on local collection reads.
  const bench = new Bench({ time: 50 })
  bench.add("collection.get", () => {
    collection.get("bench-0")
  })
  await bench.run()

  const iterations = 100
  const insertSamples: Array<number> = []
  const updateSamples: Array<number> = []

  for (let i = 0; i < iterations; i++) {
    const id = `bench-${i}`
    const t0 = performance.now()
    const insertTx = collection.insert({
      id,
      ownerId: "bench-user",
      title: `Bench note ${i}`,
      bodyHtml: "<p>Body</p>",
      archived: false,
      position: i,
      revision: 1,
      updatedAt: "2026-12-12T00:00:00.000Z"
    })
    const visibleAfterInsert = collection.get(id)
    const t1 = performance.now()
    if (!visibleAfterInsert) throw new Error(`Optimistic insert for ${id} was not immediately visible`)
    insertSamples.push(t1 - t0)
    await insertTx.when("settled")

    const t2 = performance.now()
    const updateTx = collection.update(id, (draft) => {
      draft.archived = true
    })
    const visibleAfterUpdate = collection.get(id)
    const t3 = performance.now()
    if (!visibleAfterUpdate?.archived)
      throw new Error(`Optimistic update for ${id} was not immediately visible`)
    updateSamples.push(t3 - t2)
    await updateTx.when("settled")
  }

  insertSamples.sort((a, b) => a - b)
  updateSamples.sort((a, b) => a - b)

  const mean = (xs: ReadonlyArray<number>) => xs.reduce((acc, x) => acc + x, 0) / Math.max(1, xs.length)

  process.stdout.write(
    `${JSON.stringify({
      optimisticInsertMeanMs: roundMs(mean(insertSamples)),
      optimisticInsertP95Ms: roundMs(percentile(insertSamples, 95)),
      optimisticUpdateMeanMs: roundMs(mean(updateSamples)),
      optimisticUpdateP95Ms: roundMs(percentile(updateSamples, 95)),
      budgetP95Ms: 5
    })}\n`
  )
}

await main()
