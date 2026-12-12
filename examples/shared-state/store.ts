import { Database } from "bun:sqlite"
import { Effect, Schema } from "effect"
import { Edit, type Reply, type Title } from "./contract.ts"

// One file per resource. Each committed edit doubles as its durable receipt.
export const openStore = Effect.fnUntraced(function* (file = ":memory:") {
  const db = yield* Effect.acquireRelease(
    Effect.try(() => new Database(file)),
    db => Effect.sync(() => db.close())
  )
  db.exec(`PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS edits (
      revision INTEGER PRIMARY KEY, actor TEXT NOT NULL, id TEXT NOT NULL,
      title TEXT NOT NULL, UNIQUE(actor, id)
    )`)
  const latest = db.query<typeof Title.Type, []>("SELECT revision, title FROM edits ORDER BY revision DESC LIMIT 1")
  const receipt = db.query<typeof Title.Type, [string, string]>("SELECT revision, title FROM edits WHERE actor = ? AND id = ?")
  const append = db.query("INSERT INTO edits VALUES (?, ?, ?, ?)")
  const read = () => latest.get() ?? { title: "Untitled", revision: 0 }

  const commit = db.transaction((actor: string, id: string, revision: number, title: string): typeof Reply.Type => {
    const current = read()
    const prior = receipt.get(actor, id)
    if (prior) {
      if (prior.revision !== revision + 1 || prior.title !== title) return { kind: "reused" }
      return { kind: "replayed", committed: prior.revision, current }
    }
    if (revision !== current.revision) return { kind: "conflict", current }
    append.run(revision + 1, actor, id, title)
    return { kind: "applied", current: read() }
  })

  const rename = Effect.fnUntraced(function* (actor: string, input: unknown) {
    const request = yield* Schema.decodeUnknownEffect(Edit)(input).pipe(Effect.catch(() => Effect.succeed(undefined)))
    if (!actor.trim() || !request || !request.id.trim()) return { kind: "invalid" } as const
    const { id, title, revision } = request
    if (!title.trim() || title.trim().length > 100) return { kind: "invalid" } as const
    return yield* Effect.try(() => commit.immediate(actor, id, revision, title.trim()))
  })

  return { read: Effect.try(read), rename }
})
