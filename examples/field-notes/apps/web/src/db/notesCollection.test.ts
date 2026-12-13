import { decodeNoteListPromise, type Note } from "@field-notes/contracts"
import { QueryClient } from "@tanstack/react-query"
import { expect, it } from "vitest"
import { validateNotesSearchParams } from "../App.tsx"
import { createNotesCollection, type NotesTransport } from "./notesCollection.ts"

function sampleNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "n-1",
    ownerId: "user-1",
    title: "North field fence",
    bodyHtml: "<p>Inspect posts</p>",
    archived: false,
    position: 0,
    revision: 1,
    updatedAt: "2026-12-12T00:00:00.000Z",
    ...overrides
  }
}

it("TanStack DB applies optimistic insert/archive/restore instantly and rolls back rejected mutations", async () => {
  const remote = new Map<string, Note>([["n-1", sampleNote()]])
  let rejectNextUpdate = false

  const transport: NotesTransport = {
    list: async () => [...remote.values()],
    create: async (note) => {
      remote.set(note.id, note)
    },
    update: async (note) => {
      if (rejectNextUpdate) {
        rejectNextUpdate = false
        throw new Error("Simulated server conflict")
      }
      remote.set(note.id, note)
    },
    search: async (query, includeArchived) => {
      const matches = [...remote.values()].filter(
        (n) => (includeArchived || !n.archived) && n.title.toLowerCase().includes(query.toLowerCase())
      )
      return { query, total: matches.length, matches }
    }
  }

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  const collection = createNotesCollection(queryClient, transport)
  await collection.preload()

  expect(collection.get("n-1")?.title).toBe("North field fence")

  // Optimistic insert is visible immediately before server confirmation finishes.
  const insertTx = collection.insert(sampleNote({ id: "n-2", title: "South gate", position: 1, revision: 1 }))
  expect(collection.get("n-2")?.title).toBe("South gate")
  await insertTx.when("settled")
  expect(remote.get("n-2")?.title).toBe("South gate")

  // Optimistic archive followed by restore (reverse state).
  const archiveTx = collection.update("n-2", (draft) => {
    draft.archived = true
  })
  expect(collection.get("n-2")?.archived).toBe(true)
  await archiveTx.when("settled")

  const restoreTx = collection.update("n-2", (draft) => {
    draft.archived = false
  })
  expect(collection.get("n-2")?.archived).toBe(false)
  await restoreTx.when("settled")

  // Server rejection automatically rolls back optimistic local state.
  rejectNextUpdate = true
  const rejectedTx = collection.update("n-2", (draft) => {
    draft.title = "Will roll back"
  })
  expect(collection.get("n-2")?.title).toBe("Will roll back")
  await expect(rejectedTx.when("settled")).rejects.toThrow("Simulated server conflict")
  expect(collection.get("n-2")?.title).toBe("South gate")
})

it("validates Router search params and rejects malformed note lists at the schema boundary", async () => {
  expect(validateNotesSearchParams({})).toEqual({
    filter: "active",
    noteId: undefined,
    q: undefined
  })
  expect(validateNotesSearchParams({ filter: "archived", noteId: "  n-1  ", q: "fence" })).toEqual({
    filter: "archived",
    noteId: "n-1",
    q: "fence"
  })
  expect(validateNotesSearchParams({ filter: "unknown", noteId: "   ", q: "   " })).toEqual({
    filter: "active",
    noteId: undefined,
    q: undefined
  })
  await expect(decodeNoteListPromise([{ id: "n-1", title: 123 }])).rejects.toThrow()
})
