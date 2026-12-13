import type { Hyperdrive, R2Bucket } from "@cloudflare/workers-types"
import {
  decodeHealthResponse,
  decodeNote,
  decodeNoteList,
  decodeSearchNotesResult,
  NotesRpcs
} from "@field-notes/contracts"
import { expect, it } from "@effect/vitest"
import { Cause, Effect, Exit, Layer } from "effect"
import * as RpcTest from "effect/rpc/RpcTest"
import fc from "fast-check"
import { createAuth, requireSessionUserId } from "./auth.ts"
import { testPgliteDb } from "./db/client.ts"
import { makeNotesStoreLayer, NotesStore } from "./notes.ts"
import { CurrentActor, makeFieldNotesWebHandler, NotesRpcHandlersLive } from "./rpc.ts"
import { workerHandler, type WorkerEnv } from "./worker.ts"

function failedTag<A, E>(exit: Exit.Exit<A, E>): string | undefined {
  if (!Exit.isFailure(exit)) return undefined
  const squashed = Cause.squash(exit.cause)
  if (typeof squashed === "object" && squashed !== null && "_tag" in squashed) {
    return typeof squashed._tag === "string" ? squashed._tag : undefined
  }
  return undefined
}

function makeTestWorkerEnv(): WorkerEnv {
  return {
    // SAFETY: Health route tests do not invoke Hyperdrive or R2 bindings.
    HYPERDRIVE: {} as Hyperdrive,
    // SAFETY: Health route tests do not invoke Hyperdrive or R2 bindings.
    ATTACHMENTS: {} as R2Bucket,
    SENTRY_DSN: "https://test@sentry.invalid/1",
    ENVIRONMENT: "test"
  }
}

it.effect("OpenAuth signs up and signs in users, enforces auth, and isolates notes via effect/rpc", () =>
  Effect.gen(function* () {
    const { db } = yield* testPgliteDb
    const auth = createAuth({
      db,
      secret: "test-secret-must-be-at-least-32-characters-long",
      baseURL: "http://localhost:3000"
    })

    const signUpA = yield* auth.signUpEmail({
      email: "alice@fieldnotes.test",
      password: "correct-horse-battery-staple",
      name: "Alice"
    })

    const cookieA = signUpA.headers.get("set-cookie") ?? ""
    expect(cookieA).toContain("HttpOnly")
    const headersA = new Headers({ cookie: cookieA })
    const userIdA = yield* requireSessionUserId(auth, headersA)
    expect(userIdA).toBe(signUpA.user.id)

    const bearerHeadersA = new Headers({
      authorization: `Bearer ${signUpA.tokens.access_token}`
    })
    expect(yield* requireSessionUserId(auth, bearerHeadersA)).toBe(signUpA.user.id)

    const signInA = yield* auth.signInEmail({
      email: "alice@fieldnotes.test",
      password: "correct-horse-battery-staple"
    })
    expect(signInA.user.id).toBe(signUpA.user.id)

    const badPassExit = yield* Effect.exit(
      auth.signInEmail({
        email: "alice@fieldnotes.test",
        password: "wrong-password"
      })
    )
    expect(failedTag(badPassExit)).toBe("UnauthorizedError")

    const unauthExit = yield* Effect.exit(requireSessionUserId(auth, new Headers()))
    expect(failedTag(unauthExit)).toBe("UnauthorizedError")

    const tamperedExit = yield* Effect.exit(
      requireSessionUserId(auth, new Headers({ cookie: "field_notes_access_token=tampered.jwt.token" }))
    )
    expect(failedTag(tamperedExit)).toBe("UnauthorizedError")

    const signUpB = yield* auth.signUpEmail({
      email: "bob@fieldnotes.test",
      password: "another-strong-password-123",
      name: "Bob"
    })

    const storeLayer = makeNotesStoreLayer(db)
    const rpcFor = (userId: string | undefined) =>
      RpcTest.makeClient(NotesRpcs).pipe(
        Effect.provide(
          NotesRpcHandlersLive.pipe(
            Layer.provide(Layer.mergeAll(storeLayer, Layer.succeed(CurrentActor, { userId })))
          )
        )
      )

    const clientA = yield* rpcFor(userIdA)
    const clientB = yield* rpcFor(signUpB.user.id)
    const anonClient = yield* rpcFor(undefined)

    const anonExit = yield* Effect.exit(anonClient["Notes.list"]())
    expect(failedTag(anonExit)).toBe("UnauthorizedError")

    const created = yield* clientA["Notes.create"]({
      id: "note-1",
      operationId: "op-create-1",
      title: "  Site visit notes  ",
      bodyHtml: "<p>Check north fence</p>"
    })
    expect(created.title).toBe("Site visit notes")
    expect(created.revision).toBe(1)

    // Replaying the same operation ID returns the committed note idempotently.
    const replayed = yield* clientA["Notes.create"]({
      id: "note-1",
      operationId: "op-create-1",
      title: "  Site visit notes  ",
      bodyHtml: "<p>Check north fence</p>"
    })
    expect(replayed).toEqual(created)

    // Reusing an operation ID with a different payload fails with InvalidNoteError.
    const mismatchExit = yield* Effect.exit(
      clientA["Notes.create"]({
        id: "note-1",
        operationId: "op-create-1",
        title: "Different title",
        bodyHtml: "<p>Different</p>"
      })
    )
    expect(failedTag(mismatchExit)).toBe("InvalidNoteError")

    // Tenant B cannot see or mutate Tenant A's note.
    expect(yield* clientB["Notes.list"]()).toEqual([])
    const crossTenantExit = yield* Effect.exit(
      clientB["Notes.setArchived"]({
        id: "note-1",
        operationId: "op-b-1",
        expectedRevision: 1,
        archived: true
      })
    )
    expect(failedTag(crossTenantExit)).toBe("NoteNotFoundError")

    // Archive and restore reverse states + stale revision conflict check.
    const archived = yield* clientA["Notes.setArchived"]({
      id: "note-1",
      operationId: "op-archive-1",
      expectedRevision: 1,
      archived: true
    })
    expect(archived.archived).toBe(true)
    expect(archived.revision).toBe(2)

    const staleExit = yield* Effect.exit(
      clientA["Notes.update"]({
        id: "note-1",
        operationId: "op-stale-1",
        expectedRevision: 1,
        title: "Stale edit",
        bodyHtml: "<p>Old</p>"
      })
    )
    expect(failedTag(staleExit)).toBe("NoteConflictError")

    const restored = yield* clientA["Notes.setArchived"]({
      id: "note-1",
      operationId: "op-restore-1",
      expectedRevision: 2,
      archived: false
    })
    expect(restored.archived).toBe(false)
    expect(restored.revision).toBe(3)

    // Reorder is idempotent on replay and rejects conflicting reuse of operationId.
    const created2 = yield* clientA["Notes.create"]({
      id: "note-2",
      operationId: "op-create-2",
      title: "Second note",
      bodyHtml: "<p>Gate</p>"
    })
    const reordered = yield* clientA["Notes.reorder"]({
      operationId: "op-reorder-1",
      orderedIds: [created2.id, created.id]
    })
    expect(reordered.map((n) => n.id)).toEqual(["note-2", "note-1"])
    const reorderedReplay = yield* clientA["Notes.reorder"]({
      operationId: "op-reorder-1",
      orderedIds: [created2.id, created.id]
    })
    expect(reorderedReplay.map((n) => n.id)).toEqual(["note-2", "note-1"])
    const reorderMismatchExit = yield* Effect.exit(
      clientA["Notes.reorder"]({
        operationId: "op-reorder-1",
        orderedIds: [created.id, created2.id]
      })
    )
    expect(failedTag(reorderMismatchExit)).toBe("InvalidNoteError")

    const searchResult = yield* clientA["Notes.search"]({ query: "fence", includeArchived: false })
    expect(searchResult.total).toBe(1)
    expect(searchResult.matches[0]?.id).toBe("note-1")
  })
)

it.effect("FieldNotesApi HTTP handler and Cloudflare Worker serve health, CRUD, patch, and search", () =>
  Effect.gen(function* () {
    const { db } = yield* testPgliteDb
    const auth = createAuth({
      db,
      secret: "http-secret-must-be-at-least-32-characters-long",
      baseURL: "http://localhost:3000"
    })
    const signUpHttp = yield* auth.signUpEmail({
      email: "http@fieldnotes.test",
      password: "password-123456789",
      name: "HTTP User"
    })

    const webApp = makeFieldNotesWebHandler(
      makeNotesStoreLayer(db),
      Layer.succeed(CurrentActor, { userId: signUpHttp.user.id })
    )
    yield* Effect.addFinalizer(() => Effect.promise(() => webApp.dispose()))

    const healthRes = yield* Effect.promise(() => webApp.handler(new Request("http://localhost/api/health")))
    expect(healthRes.status).toBe(200)
    expect((yield* decodeHealthResponse(yield* Effect.promise(() => healthRes.json()))).ok).toBe(true)

    const createRes = yield* Effect.promise(() =>
      webApp.handler(
        new Request("http://localhost/api/notes", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: "http-note-1",
            operationId: "http-op-1",
            title: "HTTP created note",
            bodyHtml: "<p>From HTTP API</p>"
          })
        })
      )
    )
    expect(createRes.status).toBe(200)
    const created = yield* decodeNote(yield* Effect.promise(() => createRes.json()))
    expect(created.revision).toBe(1)

    const patchRes = yield* Effect.promise(() =>
      webApp.handler(
        new Request("http://localhost/api/notes/http-note-1", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            operationId: "http-op-2",
            expectedRevision: 1,
            title: "HTTP patched note",
            bodyHtml: "<p>Updated via PATCH</p>",
            archived: true
          })
        })
      )
    )
    expect(patchRes.status).toBe(200)
    const patched = yield* decodeNote(yield* Effect.promise(() => patchRes.json()))
    expect(patched.title).toBe("HTTP patched note")
    expect(patched.archived).toBe(true)
    expect(patched.revision).toBe(3)

    const listRes = yield* Effect.promise(() => webApp.handler(new Request("http://localhost/api/notes")))
    expect(listRes.status).toBe(200)
    expect(yield* decodeNoteList(yield* Effect.promise(() => listRes.json()))).toHaveLength(1)

    const searchRes = yield* Effect.promise(() =>
      webApp.handler(
        new Request("http://localhost/api/notes/search", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query: "patched", includeArchived: true })
        })
      )
    )
    expect(searchRes.status).toBe(200)
    expect((yield* decodeSearchNotesResult(yield* Effect.promise(() => searchRes.json()))).total).toBe(1)

    const workerEnv = makeTestWorkerEnv()
    const workerHealth = yield* Effect.promise(() =>
      workerHandler.fetch(new Request("https://field-notes.example/api/health"), workerEnv)
    )
    expect(workerHealth.status).toBe(200)
    expect(workerHealth.headers.get("x-field-notes-env")).toBe("test")
    expect((yield* decodeHealthResponse(yield* Effect.promise(() => workerHealth.json()))).runtime).toBe(
      "cloudflare-workers"
    )
  })
)

it.effect(
  "property: arbitrary duplicate and reverse archive/edit sequences always converge to monotonic revisions",
  () =>
    Effect.gen(function* () {
      const { db } = yield* testPgliteDb
      const auth = createAuth({
        db,
        secret: "property-secret-must-be-at-least-32-characters",
        baseURL: "http://localhost:3000"
      })
      const signedUpProp = yield* auth.signUpEmail({
        email: "prop@fieldnotes.test",
        password: "password-123456789",
        name: "Prop"
      })

      const store = yield* NotesStore.pipe(Effect.provide(makeNotesStoreLayer(db)))
      const commandArb = fc.record({
        kind: fc.constantFrom("update" as const, "archive" as const, "restore" as const),
        title: fc.constantFrom("Alpha", "Beta", "  Gamma  ")
      })

      const samples = fc.sample(fc.array(commandArb, { minLength: 1, maxLength: 6 }), {
        seed: 42,
        numRuns: 6
      })
      yield* Effect.forEach(samples, (commands, runIndex) =>
        Effect.gen(function* () {
          const noteId = `prop-note-${runIndex}`
          const created = yield* store.create(signedUpProp.user.id, {
            id: noteId,
            operationId: `${noteId}-create`,
            title: "Initial",
            bodyHtml: "<p>Initial</p>"
          })

          let revision = created.revision
          for (const [step, cmd] of commands.entries()) {
            const opId = `${noteId}-op-${step}`
            const execute = () =>
              cmd.kind === "update"
                ? store.update(signedUpProp.user.id, {
                    id: noteId,
                    operationId: opId,
                    expectedRevision: revision,
                    title: cmd.title,
                    bodyHtml: `<p>${cmd.title.trim()}</p>`
                  })
                : store.setArchived(signedUpProp.user.id, {
                    id: noteId,
                    operationId: opId,
                    expectedRevision: revision,
                    archived: cmd.kind === "archive"
                  })

            const next = yield* execute()
            expect(next.revision).toBe(revision + 1)
            const replay = yield* execute()
            expect(replay).toEqual(next)
            revision = next.revision
          }
        })
      )
    })
)

it.effect("enforces Worker HSTS headers and raw-SQL composite tenant foreign keys", () =>
  Effect.gen(function* () {
    const res = yield* Effect.promise(() =>
      workerHandler.fetch(new Request("https://fieldnotes.example/api/health"), makeTestWorkerEnv())
    )
    expect(res.status).toBe(200)
    expect(res.headers.get("Strict-Transport-Security")).toBe("max-age=63072000; includeSubDomains; preload")
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff")
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin")

    const { client } = yield* testPgliteDb
    yield* Effect.promise(() =>
      client.exec(`
        INSERT INTO "user" ("id", "name", "email") VALUES
          ('u-a', 'Alice', 'a@test.local'),
          ('u-b', 'Bob', 'b@test.local');
        INSERT INTO "notes" ("id", "owner_id", "title", "updated_at") VALUES
          ('n-a', 'u-a', 'Alice Note', '2026-06-01T00:00:00.000Z');
      `)
    )

    // Raw SQL attempt to link Owner B's receipt to Owner A's note must fail composite FK
    const crossErr = yield* Effect.promise(() =>
      client
        .query(
          `INSERT INTO "note_receipts" ("owner_id", "operation_id", "note_id", "payload_hash")
           VALUES ('u-b', 'op-x', 'n-a', 'hash')`
        )
        .then(() => undefined)
        .catch((cause) => String(cause))
    )
    expect(String(crossErr)).toMatch(/foreign key/iu)
  })
)
