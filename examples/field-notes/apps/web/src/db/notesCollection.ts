import {
  decodeNoteListPromise,
  decodeSearchNotesResultPromise,
  type Note,
  type SearchNotesResult
} from "@field-notes/contracts"
import { queryCollectionOptions } from "@tanstack/query-db-collection"
import { createCollection } from "@tanstack/react-db"
import type { QueryClient } from "@tanstack/react-query"

export interface NotesTransport {
  readonly list: () => Promise<Array<Note>>
  readonly create: (note: Note) => Promise<void>
  readonly update: (note: Note) => Promise<void>
  readonly search: (query: string, includeArchived: boolean) => Promise<SearchNotesResult>
}

export function createHttpNotesTransport(baseUrl = ""): NotesTransport {
  return {
    async list() {
      const response = await fetch(`${baseUrl}/api/notes`, { credentials: "include" })
      if (!response.ok) throw new Error(`Failed to load notes (${response.status})`)
      return [...(await decodeNoteListPromise(await response.json()))]
    },
    async create(note) {
      const response = await fetch(`${baseUrl}/api/notes`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: note.id,
          operationId: crypto.randomUUID(),
          title: note.title,
          bodyHtml: note.bodyHtml
        })
      })
      if (!response.ok) throw new Error(`Create failed (${response.status})`)
    },
    async update(note) {
      const response = await fetch(`${baseUrl}/api/notes/${encodeURIComponent(note.id)}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          operationId: crypto.randomUUID(),
          expectedRevision: note.revision,
          title: note.title,
          bodyHtml: note.bodyHtml,
          archived: note.archived
        })
      })
      if (!response.ok) throw new Error(`Update failed (${response.status})`)
    },
    async search(query, includeArchived) {
      const response = await fetch(`${baseUrl}/api/notes/search`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, includeArchived })
      })
      if (!response.ok) throw new Error(`Search failed (${response.status})`)
      return decodeSearchNotesResultPromise(await response.json())
    }
  }
}

export function createNotesCollection(queryClient: QueryClient, transport: NotesTransport) {
  return createCollection(
    queryCollectionOptions<Note>({
      queryKey: ["field-notes"],
      queryClient,
      queryFn: () => transport.list(),
      getKey: (note) => note.id,
      onInsert: async ({ transaction, collection }) => {
        for (const mutation of transaction.mutations) {
          await transport.create(mutation.modified)
        }
        await collection.utils.refetch()
      },
      onUpdate: async ({ transaction, collection }) => {
        for (const mutation of transaction.mutations) {
          await transport.update(mutation.modified)
        }
        await collection.utils.refetch()
      }
    })
  )
}
