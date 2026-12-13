import { Button } from "@base-ui/react/button"
import { DndContext, type DragEndEvent, useDraggable, useDroppable } from "@dnd-kit/core"
import {
  decodeAuthSessionPromise,
  type Note,
  type NotesSearchParams,
  type NotesSearchRawInput
} from "@field-notes/contracts"
import { trackWebEvent } from "@field-notes/observability/web"
import { LegendList } from "@legendapp/list/react"
import { createClient } from "@openauthjs/openauth/client"
import { eq, useLiveQuery } from "@tanstack/react-db"
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer"
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useNavigate,
  useSearch
} from "@tanstack/react-router"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { Archive, ArchiveRestore, Plus, Search } from "lucide-react"
import { useState } from "react"
import { createHttpNotesTransport, createNotesCollection } from "./db/notesCollection.ts"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000 }
  }
})
const transport = createHttpNotesTransport()
const notesCollection = createNotesCollection(queryClient, transport)
const authClient = createClient({
  clientID: "field-notes-web",
  issuer: typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"
})

function DraggableNoteRow(props: {
  readonly note: Note
  readonly selected: boolean
  readonly onSelect: (id: string) => void
  readonly onToggleArchive: (note: Note) => void
}) {
  const draggable = useDraggable({ id: props.note.id })
  const droppable = useDroppable({ id: props.note.id })
  return (
    <div
      ref={(node) => {
        draggable.setNodeRef(node)
        droppable.setNodeRef(node)
      }}
      {...draggable.attributes}
      {...draggable.listeners}
      className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm ${
        props.selected ? "border-indigo-400 bg-zinc-800" : "border-zinc-800 bg-zinc-900"
      }`}
    >
      <button
        type="button"
        onClick={() => props.onSelect(props.note.id)}
        className="flex-1 truncate text-left font-medium text-zinc-100"
      >
        {props.note.title}
      </button>
      <Button
        onClick={() => props.onToggleArchive(props.note)}
        aria-label={props.note.archived ? "Restore note" : "Archive note"}
        className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
      >
        {props.note.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
      </Button>
    </div>
  )
}

function NoteEditor(props: {
  readonly note: Note
  readonly onSave: (title: string, bodyHtml: string) => void
}) {
  const [title, setTitle] = useState(props.note.title)
  const editor = useEditor({
    extensions: [StarterKit],
    content: props.note.bodyHtml
  })

  return (
    <form
      className="flex flex-1 flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        props.onSave(title, editor ? editor.getHTML() : props.note.bodyHtml)
      }}
    >
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        aria-label="Note title"
        className="rounded border border-zinc-800 bg-zinc-900 px-3 py-2 text-lg font-semibold"
      />
      <div className="min-h-48 rounded border border-zinc-800 bg-zinc-900 p-3">
        <EditorContent editor={editor} />
      </div>
      <div className="flex justify-end">
        <Button
          type="submit"
          className="rounded bg-indigo-500 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-400"
        >
          Save note
        </Button>
      </div>
    </form>
  )
}

function NotesWorkspace() {
  const search = useSearch({ from: indexRoute.id })
  const navigate = useNavigate({ from: indexRoute.id })
  const session = useQuery({
    queryKey: ["auth-session"],
    queryFn: async () => {
      const response = await fetch("/api/auth/me", { credentials: "include" })
      if (!response.ok) return null
      return decodeAuthSessionPromise(await response.json())
    },
    retry: false
  })
  const showArchived = search.filter === "archived"

  // Primary data: instant live query over TanStack DB local collection (zero spinners).
  const liveNotes = useLiveQuery({
    query: (q) => q.from({ note: notesCollection }).where(({ note }) => eq(note.archived, showArchived))
  })
  const items: ReadonlyArray<Note> = liveNotes.data

  // Fallback to TanStack Query only for unnormalized server-side search, debounced via TanStack Pacer.
  const [searchQuery] = useDebouncedValue(search.q?.trim() ?? "", { wait: 150 })
  const serverSearch = useQuery({
    queryKey: ["notes-search", searchQuery, showArchived],
    queryFn: () => transport.search(searchQuery, showArchived),
    enabled: searchQuery.length > 0
  })

  const visibleNotes = searchQuery.length > 0 ? (serverSearch.data?.matches ?? items) : items
  const activeNote = visibleNotes.find((n) => n.id === search.noteId) ?? visibleNotes[0]

  const createNote = () => {
    const id = crypto.randomUUID()
    const next: Note = {
      id,
      ownerId: session.data?.userId ?? "local",
      title: "Untitled note",
      bodyHtml: "<p></p>",
      archived: false,
      position: items.length,
      revision: 0,
      updatedAt: new Date().toISOString()
    }
    notesCollection.insert(next)
    trackWebEvent("note.created", { noteId: id })
    void navigate({ search: { ...search, filter: "active", noteId: id } })
  }

  const toggleArchive = (note: Note) => {
    notesCollection.update(note.id, (draft) => {
      draft.archived = !note.archived
    })
    trackWebEvent(note.archived ? "note.restored" : "note.archived", { noteId: note.id })
  }

  const handleDragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return
    const target = items.find((n) => n.id === String(event.over?.id))
    if (!target) return
    notesCollection.update(String(event.active.id), (draft) => {
      draft.position = target.position
    })
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-4 p-6">
      <header className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold">Field Notes</h1>
          <nav className="flex gap-1" aria-label="Filter notes">
            {(["active", "archived"] as const).map((tab) => (
              <Button
                key={tab}
                onClick={() => void navigate({ search: { ...search, filter: tab } })}
                className={`rounded px-2.5 py-1 text-xs font-medium capitalize ${
                  search.filter === tab ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {tab}
              </Button>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs">
            <Search className="size-3.5 text-zinc-400" />
            <input
              value={search.q ?? ""}
              onChange={(event) =>
                void navigate({ search: { ...search, q: event.target.value || undefined } })
              }
              placeholder="Search notes"
              className="bg-transparent outline-none"
            />
          </label>
          {!session.data ? (
            <Button
              onClick={() => {
                void authClient
                  .authorize(window.location.origin, "code", { pkce: true })
                  .then(({ challenge, url }) => {
                    sessionStorage.setItem("openauth_challenge", JSON.stringify(challenge))
                    window.location.assign(url)
                  })
              }}
              className="rounded border border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Sign in
            </Button>
          ) : null}
          <Button
            onClick={createNote}
            className="flex items-center gap-1 rounded bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
          >
            <Plus className="size-3.5" /> New note
          </Button>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-6 md:grid-cols-[280px_1fr]">
        <DndContext onDragEnd={handleDragEnd}>
          <LegendList
            data={visibleNotes}
            keyExtractor={(item) => item.id}
            estimatedItemSize={48}
            renderItem={({ item }) => (
              <DraggableNoteRow
                note={item}
                selected={item.id === activeNote?.id}
                onSelect={(id) => void navigate({ search: { ...search, noteId: id } })}
                onToggleArchive={toggleArchive}
              />
            )}
          />
        </DndContext>

        {activeNote ? (
          <NoteEditor
            key={`${activeNote.id}:${activeNote.revision}`}
            note={activeNote}
            onSave={(title, bodyHtml) => {
              notesCollection.update(activeNote.id, (draft) => {
                draft.title = title
                draft.bodyHtml = bodyHtml
              })
              trackWebEvent("note.updated", { noteId: activeNote.id })
            }}
          />
        ) : (
          <p className="text-sm text-zinc-500">Select or create a note to start writing.</p>
        )}
      </div>
    </div>
  )
}

const rootRoute = createRootRoute({
  component: () => <Outlet />
})

export function validateNotesSearchParams(raw: NotesSearchRawInput): NotesSearchParams {
  return {
    filter: raw.filter === "archived" ? "archived" : "active",
    noteId: typeof raw.noteId === "string" && raw.noteId.trim().length > 0 ? raw.noteId.trim() : undefined,
    q: typeof raw.q === "string" && raw.q.trim().length > 0 ? raw.q : undefined
  }
}

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: validateNotesSearchParams,
  component: NotesWorkspace
})

const router = createRouter({
  routeTree: rootRoute.addChildren([indexRoute])
})

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
