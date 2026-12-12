// One in-memory resource. A real server resolves the resource and actor from authorized context.
export function createStore() {
  const receipts = new Map()
  let current = { title: "Untitled", revision: 0 }

  function rename(actor, input) {
    const { id, title, revision } = input ?? {}
    if (typeof actor !== "string" || !actor.trim() ||
        typeof id !== "string" || !id.trim() ||
        !Number.isSafeInteger(revision) || revision < 0 ||
        typeof title !== "string" || !title.trim() || title.trim().length > 100) {
      return { kind: "invalid" }
    }
    const key = JSON.stringify([actor, id])
    const value = title.trim()
    const prior = receipts.get(key)
    // A successful retry can arrive after another person's edit.
    if (prior) {
      if (prior.expected !== revision || prior.title !== value) return { kind: "reused" }
      return { kind: "replayed", committed: prior.committed, current: { ...current } }
    }
    if (revision !== current.revision) return { kind: "conflict", current: { ...current } }
    current = { title: value, revision: revision + 1 }
    receipts.set(key, { title: value, expected: revision, committed: current.revision })
    return { kind: "applied", current: { ...current } }
  }
  return { read: () => ({ ...current }), rename }
}
