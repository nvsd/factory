import { Schema } from "effect"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Rpc from "effect/rpc/Rpc"
import * as RpcGroup from "effect/rpc/RpcGroup"

export const NoteId = Schema.NonEmptyString
export const UserId = Schema.NonEmptyString

export const Note = Schema.Struct({
  id: NoteId,
  ownerId: UserId,
  title: Schema.NonEmptyString,
  bodyHtml: Schema.String,
  archived: Schema.Boolean,
  position: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  revision: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  updatedAt: Schema.String
})
export type Note = typeof Note.Type

export const CreateNoteInput = Schema.Struct({
  id: NoteId,
  operationId: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  bodyHtml: Schema.String
})
export type CreateNoteInput = typeof CreateNoteInput.Type

export const UpdateNoteInput = Schema.Struct({
  id: NoteId,
  operationId: Schema.NonEmptyString,
  expectedRevision: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  title: Schema.NonEmptyString,
  bodyHtml: Schema.String
})
export type UpdateNoteInput = typeof UpdateNoteInput.Type

export const ArchiveNoteInput = Schema.Struct({
  id: NoteId,
  operationId: Schema.NonEmptyString,
  expectedRevision: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  archived: Schema.Boolean
})
export type ArchiveNoteInput = typeof ArchiveNoteInput.Type

export const PatchNoteInput = Schema.Struct({
  operationId: Schema.NonEmptyString,
  expectedRevision: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  title: Schema.NonEmptyString,
  bodyHtml: Schema.String,
  archived: Schema.Boolean
})
export type PatchNoteInput = typeof PatchNoteInput.Type

export const ReorderNotesInput = Schema.Struct({
  operationId: Schema.NonEmptyString,
  orderedIds: Schema.Array(NoteId)
})
export type ReorderNotesInput = typeof ReorderNotesInput.Type

export const SearchNotesInput = Schema.Struct({
  query: Schema.String,
  includeArchived: Schema.Boolean
})
export type SearchNotesInput = typeof SearchNotesInput.Type

export const SearchNotesResult = Schema.Struct({
  query: Schema.String,
  total: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  matches: Schema.Array(Note)
})
export type SearchNotesResult = typeof SearchNotesResult.Type

export class UnauthorizedError extends Schema.TaggedError<
  UnauthorizedError,
  { readonly brand: unique symbol }
>()("UnauthorizedError", {
  message: Schema.String
}) {}

export class NoteNotFoundError extends Schema.TaggedError<
  NoteNotFoundError,
  { readonly brand: unique symbol }
>()("NoteNotFoundError", {
  noteId: NoteId
}) {}

export class NoteConflictError extends Schema.TaggedError<
  NoteConflictError,
  { readonly brand: unique symbol }
>()("NoteConflictError", {
  noteId: NoteId,
  currentRevision: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  current: Note
}) {}

export class InvalidNoteError extends Schema.TaggedError<
  InvalidNoteError,
  { readonly brand: unique symbol }
>()("InvalidNoteError", {
  message: Schema.String
}) {}

export const NotesError = Schema.Union([
  UnauthorizedError,
  NoteNotFoundError,
  NoteConflictError,
  InvalidNoteError
])
export type NotesError = typeof NotesError.Type

export const NotesRpcs = RpcGroup.make(
  Rpc.make("Notes.list", {
    success: Schema.Array(Note),
    error: UnauthorizedError
  }),
  Rpc.make("Notes.create", {
    payload: CreateNoteInput,
    success: Note,
    error: NotesError
  }),
  Rpc.make("Notes.update", {
    payload: UpdateNoteInput,
    success: Note,
    error: NotesError
  }),
  Rpc.make("Notes.setArchived", {
    payload: ArchiveNoteInput,
    success: Note,
    error: NotesError
  }),
  Rpc.make("Notes.reorder", {
    payload: ReorderNotesInput,
    success: Schema.Array(Note),
    error: NotesError
  }),
  Rpc.make("Notes.search", {
    payload: SearchNotesInput,
    success: SearchNotesResult,
    error: UnauthorizedError
  })
)

export const HealthResponse = Schema.Struct({
  ok: Schema.Boolean,
  service: Schema.String,
  runtime: Schema.String
})

const HealthGroup = HttpApiGroup.make("health").add(
  HttpApiEndpoint.get("status", "/api/health", {
    success: HealthResponse
  })
)

const NotesHttpGroup = HttpApiGroup.make("notes")
  .add(
    HttpApiEndpoint.get("list", "/api/notes", {
      success: Schema.Array(Note),
      error: UnauthorizedError
    })
  )
  .add(
    HttpApiEndpoint.post("create", "/api/notes", {
      payload: CreateNoteInput,
      success: Note,
      error: NotesError
    })
  )
  .add(
    HttpApiEndpoint.patch("patch", "/api/notes/:id", {
      params: { id: NoteId },
      payload: PatchNoteInput,
      success: Note,
      error: NotesError
    })
  )
  .add(
    HttpApiEndpoint.post("search", "/api/notes/search", {
      payload: SearchNotesInput,
      success: SearchNotesResult,
      error: UnauthorizedError
    })
  )

export const FieldNotesApi = HttpApi.make("field-notes").add(HealthGroup).add(NotesHttpGroup)

// Narrow Electron IPC contract validated by Effect Schema in main.
export const DesktopIpcRequest = Schema.Union([
  Schema.Struct({
    channel: Schema.Literal("desktop:get-prefs")
  }),
  Schema.Struct({
    channel: Schema.Literal("desktop:set-theme"),
    theme: Schema.Literals(["system", "light", "dark"])
  }),
  Schema.Struct({
    channel: Schema.Literal("desktop:save-token"),
    account: Schema.NonEmptyString,
    token: Schema.NonEmptyString
  })
])
export type DesktopIpcRequest = typeof DesktopIpcRequest.Type

export const DesktopIpcResponse = Schema.Union([
  Schema.Struct({
    ok: Schema.Literal(true),
    theme: Schema.Literals(["system", "light", "dark"])
  }),
  Schema.Struct({
    ok: Schema.Literal(true),
    stored: Schema.Literal(true)
  }),
  Schema.Struct({
    ok: Schema.Literal(false),
    reason: Schema.String
  })
])
export type DesktopIpcResponse = typeof DesktopIpcResponse.Type

export const AuthSession = Schema.Struct({
  userId: UserId
})
export type AuthSession = typeof AuthSession.Type

export const NotesSearchParams = Schema.Struct({
  filter: Schema.Literals(["active", "archived"]),
  noteId: Schema.optional(Schema.String),
  q: Schema.optional(Schema.String)
})
export type NotesSearchParams = typeof NotesSearchParams.Type

export const NotesSearchRawInput = Schema.Struct({
  filter: Schema.optional(Schema.String),
  noteId: Schema.optional(Schema.String),
  q: Schema.optional(Schema.String)
})
export type NotesSearchRawInput = typeof NotesSearchRawInput.Type

export const decodeNote = Schema.decodeUnknownEffect(Note)
export const decodeNoteList = Schema.decodeUnknownEffect(Schema.Array(Note))
export const decodeSearchNotesResult = Schema.decodeUnknownEffect(SearchNotesResult)
export const decodeHealthResponse = Schema.decodeUnknownEffect(HealthResponse)
export const decodeNoteListPromise = Schema.decodeUnknownPromise(Schema.Array(Note))
export const decodeSearchNotesResultPromise = Schema.decodeUnknownPromise(SearchNotesResult)
export const decodeAuthSessionPromise = Schema.decodeUnknownPromise(AuthSession)
export const decodeCreateNote = Schema.decodeUnknownEffect(CreateNoteInput)
export const decodeUpdateNote = Schema.decodeUnknownEffect(UpdateNoteInput)
export const decodeArchiveNote = Schema.decodeUnknownEffect(ArchiveNoteInput)
export const decodeDesktopIpcRequest = Schema.decodeUnknownEffect(DesktopIpcRequest)
