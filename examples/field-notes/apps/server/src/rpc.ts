import { FieldNotesApi, NotesRpcs, UnauthorizedError } from "@field-notes/contracts"
import { Context, Effect, Layer } from "effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { NotesStore } from "./notes.ts"

export class CurrentActor extends Context.Service<CurrentActor, { readonly userId: string | undefined }>()(
  "@field-notes/server/rpc/CurrentActor"
) {}

const requireActor = Effect.gen(function* () {
  const actor = yield* CurrentActor
  if (!actor.userId) return yield* new UnauthorizedError({ message: "Sign in required" })
  return actor.userId
})

export const NotesRpcHandlersLive = NotesRpcs.toLayer(
  Effect.gen(function* () {
    const store = yield* NotesStore
    return NotesRpcs.of({
      "Notes.list": Effect.fn("NotesRpc.list")(function* () {
        const userId = yield* requireActor
        return yield* store.list(userId)
      }),
      "Notes.create": Effect.fn("NotesRpc.create")(function* (payload) {
        const userId = yield* requireActor
        return yield* store.create(userId, payload)
      }),
      "Notes.update": Effect.fn("NotesRpc.update")(function* (payload) {
        const userId = yield* requireActor
        return yield* store.update(userId, payload)
      }),
      "Notes.setArchived": Effect.fn("NotesRpc.setArchived")(function* (payload) {
        const userId = yield* requireActor
        return yield* store.setArchived(userId, payload)
      }),
      "Notes.reorder": Effect.fn("NotesRpc.reorder")(function* (payload) {
        const userId = yield* requireActor
        return yield* store.reorder(userId, payload)
      }),
      "Notes.search": Effect.fn("NotesRpc.search")(function* (payload) {
        const userId = yield* requireActor
        return yield* store.search(userId, payload)
      })
    })
  })
)

const HealthGroupLive = HttpApiBuilder.group(FieldNotesApi, "health", (handlers) =>
  handlers.handle("status", () =>
    Effect.succeed({
      ok: true,
      service: "field-notes",
      runtime: "effect-4"
    })
  )
)

const NotesHttpGroupLive = HttpApiBuilder.group(FieldNotesApi, "notes", (handlers) =>
  handlers
    .handle("list", () =>
      Effect.gen(function* () {
        const store = yield* NotesStore
        const userId = yield* requireActor
        return yield* store.list(userId)
      })
    )
    .handle("create", ({ payload }) =>
      Effect.gen(function* () {
        const store = yield* NotesStore
        const userId = yield* requireActor
        return yield* store.create(userId, payload)
      })
    )
    .handle("patch", ({ params, payload }) =>
      Effect.gen(function* () {
        const store = yield* NotesStore
        const userId = yield* requireActor
        const updated = yield* store.update(userId, {
          id: params.id,
          operationId: `${payload.operationId}:edit`,
          expectedRevision: payload.expectedRevision,
          title: payload.title,
          bodyHtml: payload.bodyHtml
        })
        if (updated.archived === payload.archived) return updated
        return yield* store.setArchived(userId, {
          id: params.id,
          operationId: `${payload.operationId}:archive`,
          expectedRevision: updated.revision,
          archived: payload.archived
        })
      })
    )
    .handle("search", ({ payload }) =>
      Effect.gen(function* () {
        const store = yield* NotesStore
        const userId = yield* requireActor
        return yield* store.search(userId, payload)
      })
    )
)

export const FieldNotesApiLive = HttpApiBuilder.layer(FieldNotesApi).pipe(
  Layer.provide(Layer.mergeAll(HealthGroupLive, NotesHttpGroupLive))
)

export function makeFieldNotesWebHandler(
  storeLayer: Layer.Layer<NotesStore>,
  actorLayer: Layer.Layer<CurrentActor>
) {
  const appLayer = FieldNotesApiLive.pipe(
    Layer.provide(HttpServer.layerServices),
    Layer.provideMerge(Layer.mergeAll(storeLayer, actorLayer))
  )
  return HttpRouter.toWebHandler(appLayer, { disableLogger: true })
}
