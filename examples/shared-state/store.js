import { Database } from "bun:sqlite"

// One file per resource. Each committed edit doubles as its durable receipt.
export function createStore(file = ":memory:") {
  const db = new Database(file)
  db.exec(`PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS edits (
      revision INTEGER PRIMARY KEY, actor TEXT NOT NULL, id TEXT NOT NULL,
      title TEXT NOT NULL, UNIQUE(actor, id)
    )`)
  const latest = db.query("SELECT revision, title FROM edits ORDER BY revision DESC LIMIT 1")
  const receipt = db.query("SELECT revision, title FROM edits WHERE actor = ? AND id = ?")
  const append = db.query("INSERT INTO edits VALUES (?, ?, ?, ?)")
  const read = () => latest.get() ?? { title: "Untitled", revision: 0 }

  const commit = db.transaction((actor, id, revision, title) => {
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

  function rename(actor, input) {
    const { id, title, revision } = input ?? {}
    if (typeof actor !== "string" || !actor.trim() ||
        typeof id !== "string" || !id.trim() ||
        !Number.isSafeInteger(revision) || revision < 0 ||
        typeof title !== "string" || !title.trim() || title.trim().length > 100) {
      return { kind: "invalid" }
    }
    return commit.immediate(actor, id, revision, title.trim())
  }
  return { read, rename, close: () => db.close() }
}
