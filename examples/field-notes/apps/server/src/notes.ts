import {
  type ArchiveNoteInput,
  type CreateNoteInput,
  InvalidNoteError,
  type Note,
  NoteConflictError,
  NoteNotFoundError,
  type NotesError,
  type ReorderNotesInput,
  type SearchNotesInput,
  type SearchNotesResult,
  type UpdateNoteInput
} from "@field-notes/contracts"
import { and, asc, eq } from "drizzle-orm"
import {
  Array as EffectArray,
  Context,
  DateTime,
  Effect,
  Layer,
  Schema,
  String as EffectString
} from "effect"
import type { FieldNotesDb } from "./db/client.ts"
import { noteReceipts, notes } from "./db/schema.ts"

const MAX_TITLE_LENGTH = 120

const DigestParts = Schema.Array(Schema.Union([Schema.String, Schema.Finite, Schema.Boolean]))
const encodeDigestParts = Schema.encodeUnknownEffect(Schema.fromJsonString(DigestParts))

function normalizeTitle(raw: string): Effect.Effect<string, InvalidNoteError> {
  const trimmed = EffectString.trim(raw)
  if (!trimmed || trimmed.length > MAX_TITLE_LENGTH) {
    return Effect.fail(
      new InvalidNoteError({ message: `Title must be 1 to ${MAX_TITLE_LENGTH} characters.` })
    )
  }
  return Effect.succeed(trimmed)
}

function payloadDigest(
  parts: ReadonlyArray<string | number | boolean>
): Effect.Effect<string, InvalidNoteError> {
  return encodeDigestParts(parts).pipe(
    Effect.mapError(
      (cause) => new InvalidNoteError({ message: `Failed to digest payload: ${String(cause)}` })
    )
  )
}

export interface NotesStoreApi {
  readonly list: (ownerId: string) => Effect.Effect<ReadonlyArray<Note>>
  readonly create: (ownerId: string, input: CreateNoteInput) => Effect.Effect<Note, NotesError>
  readonly update: (ownerId: string, input: UpdateNoteInput) => Effect.Effect<Note, NotesError>
  readonly setArchived: (ownerId: string, input: ArchiveNoteInput) => Effect.Effect<Note, NotesError>
  readonly reorder: (
    ownerId: string,
    input: ReorderNotesInput
  ) => Effect.Effect<ReadonlyArray<Note>, NotesError>
  readonly search: (ownerId: string, input: SearchNotesInput) => Effect.Effect<SearchNotesResult>
}

export class NotesStore extends Context.Service<NotesStore, NotesStoreApi>()(
  "@field-notes/server/notes/NotesStore"
) {}

export const makeNotesStore = (db: FieldNotesDb): NotesStoreApi => {
  const runDb = <A>(thunk: () => Promise<A>) =>
    Effect.tryPromise({
      try: thunk,
      catch: (cause) =>
        new InvalidNoteError({ message: cause instanceof Error ? cause.message : String(cause) })
    })

  const findOwnedNote = (ownerId: string, noteId: string) =>
    runDb(() =>
      db
        .select()
        .from(notes)
        .where(and(eq(notes.id, noteId), eq(notes.ownerId, ownerId)))
        .then((rows) => rows[0])
    )

  const list = Effect.fn("NotesStore.list")(function* (ownerId: string) {
    return yield* Effect.promise(() =>
      db.select().from(notes).where(eq(notes.ownerId, ownerId)).orderBy(asc(notes.position), asc(notes.id))
    )
  })

  const checkReceipt = Effect.fn("NotesStore.checkReceipt")(function* (
    ownerId: string,
    operationId: string,
    expectedHash: string
  ) {
    const existing = yield* runDb(() =>
      db
        .select()
        .from(noteReceipts)
        .where(and(eq(noteReceipts.ownerId, ownerId), eq(noteReceipts.operationId, operationId)))
        .then((rows) => rows[0])
    )
    if (!existing) return undefined
    if (existing.payloadHash !== expectedHash) {
      return yield* new InvalidNoteError({ message: "Operation ID reused for different payload." })
    }
    const note = yield* findOwnedNote(ownerId, existing.noteId)
    if (!note) return yield* new NoteNotFoundError({ noteId: existing.noteId })
    return note
  })

  const create = Effect.fn("NotesStore.create")(function* (ownerId: string, input: CreateNoteInput) {
    const title = yield* normalizeTitle(input.title)
    const digest = yield* payloadDigest(["create", input.id, title, input.bodyHtml])
    const replayed = yield* checkReceipt(ownerId, input.operationId, digest)
    if (replayed) return replayed

    const nowIso = DateTime.formatIso(yield* DateTime.now)
    const current = yield* list(ownerId)
    const nextNote: Note = {
      id: input.id,
      ownerId,
      title,
      bodyHtml: input.bodyHtml,
      archived: false,
      position: current.length,
      revision: 1,
      updatedAt: nowIso
    }

    yield* runDb(() =>
      db.transaction((tx) =>
        tx
          .insert(notes)
          .values(nextNote)
          .then(() =>
            tx.insert(noteReceipts).values({
              ownerId,
              operationId: input.operationId,
              noteId: nextNote.id,
              payloadHash: digest
            })
          )
      )
    )
    return nextNote
  })

  const update = Effect.fn("NotesStore.update")(function* (ownerId: string, input: UpdateNoteInput) {
    const title = yield* normalizeTitle(input.title)
    const digest = yield* payloadDigest(["update", input.id, input.expectedRevision, title, input.bodyHtml])
    const replayed = yield* checkReceipt(ownerId, input.operationId, digest)
    if (replayed) return replayed

    const existing = yield* findOwnedNote(ownerId, input.id)
    if (!existing) return yield* new NoteNotFoundError({ noteId: input.id })
    if (existing.revision !== input.expectedRevision) {
      return yield* new NoteConflictError({
        noteId: existing.id,
        currentRevision: existing.revision,
        current: existing
      })
    }

    const updated: Note = {
      ...existing,
      title,
      bodyHtml: input.bodyHtml,
      revision: existing.revision + 1,
      updatedAt: DateTime.formatIso(yield* DateTime.now)
    }

    yield* runDb(() =>
      db.transaction((tx) =>
        tx
          .update(notes)
          .set({
            title: updated.title,
            bodyHtml: updated.bodyHtml,
            revision: updated.revision,
            updatedAt: updated.updatedAt
          })
          .where(and(eq(notes.id, existing.id), eq(notes.ownerId, ownerId)))
          .then(() =>
            tx.insert(noteReceipts).values({
              ownerId,
              operationId: input.operationId,
              noteId: updated.id,
              payloadHash: digest
            })
          )
      )
    )
    return updated
  })

  const setArchived = Effect.fn("NotesStore.setArchived")(function* (
    ownerId: string,
    input: ArchiveNoteInput
  ) {
    const digest = yield* payloadDigest(["archive", input.id, input.expectedRevision, input.archived])
    const replayed = yield* checkReceipt(ownerId, input.operationId, digest)
    if (replayed) return replayed

    const existing = yield* findOwnedNote(ownerId, input.id)
    if (!existing) return yield* new NoteNotFoundError({ noteId: input.id })
    if (existing.revision !== input.expectedRevision) {
      return yield* new NoteConflictError({
        noteId: existing.id,
        currentRevision: existing.revision,
        current: existing
      })
    }

    const updated: Note = {
      ...existing,
      archived: input.archived,
      revision: existing.revision + 1,
      updatedAt: DateTime.formatIso(yield* DateTime.now)
    }

    yield* runDb(() =>
      db.transaction((tx) =>
        tx
          .update(notes)
          .set({
            archived: updated.archived,
            revision: updated.revision,
            updatedAt: updated.updatedAt
          })
          .where(and(eq(notes.id, existing.id), eq(notes.ownerId, ownerId)))
          .then(() =>
            tx.insert(noteReceipts).values({
              ownerId,
              operationId: input.operationId,
              noteId: updated.id,
              payloadHash: digest
            })
          )
      )
    )
    return updated
  })

  const reorder = Effect.fn("NotesStore.reorder")(function* (ownerId: string, input: ReorderNotesInput) {
    const digest = yield* payloadDigest(["reorder", ...input.orderedIds])
    const existingReceipt = yield* runDb(() =>
      db
        .select()
        .from(noteReceipts)
        .where(and(eq(noteReceipts.ownerId, ownerId), eq(noteReceipts.operationId, input.operationId)))
        .then((rows) => rows[0])
    )
    if (existingReceipt) {
      if (existingReceipt.payloadHash !== digest) {
        return yield* new InvalidNoteError({ message: "Operation ID reused for different payload." })
      }
      return yield* list(ownerId)
    }

    const nowIso = DateTime.formatIso(yield* DateTime.now)
    yield* runDb(() =>
      db.transaction((tx) => {
        let chain: Promise<void> = Promise.resolve()
        for (const [index, noteId] of input.orderedIds.entries()) {
          chain = chain.then(() =>
            tx
              .update(notes)
              .set({ position: index, updatedAt: nowIso })
              .where(and(eq(notes.id, noteId), eq(notes.ownerId, ownerId)))
              .then(() => undefined)
          )
        }
        return chain.then(() =>
          tx.insert(noteReceipts).values({
            ownerId,
            operationId: input.operationId,
            noteId: input.orderedIds[0] ?? "reorder",
            payloadHash: digest
          })
        )
      })
    )
    return yield* list(ownerId)
  })

  const search = Effect.fn("NotesStore.search")(function* (ownerId: string, input: SearchNotesInput) {
    const trimmedQuery = EffectString.trim(input.query)
    const needle = EffectString.toLowerCase(trimmedQuery)
    const rows = yield* list(ownerId)
    const matches = EffectArray.filter(rows, (note) => {
      if (!input.includeArchived && note.archived) return false
      if (!needle) return true
      return (
        EffectString.includes(EffectString.toLowerCase(note.title), needle) ||
        EffectString.includes(EffectString.toLowerCase(note.bodyHtml), needle)
      )
    })
    return { query: trimmedQuery, total: matches.length, matches }
  })

  return { list, create, update, setArchived, reorder, search }
}

export const makeNotesStoreLayer = (db: FieldNotesDb) => Layer.succeed(NotesStore, makeNotesStore(db))
