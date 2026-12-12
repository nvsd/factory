import { NotesRpcs } from "@field-notes/contracts"
import { expect, it } from "@effect/vitest"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { Effect, Exit, Layer } from "effect"
import * as RpcTest from "effect/rpc/RpcTest"
import fc from "fast-check"
import { createAuth, requireSessionUserId } from "./auth.ts"
import { INITIAL_SQL } from "./db/schema.ts"
import { makeNotesStoreLayer, NotesStore } from "./notes.ts"
import { CurrentActor, NotesRpcHandlersLive } from "./rpc.ts"

const makeTestDb = () =>
  Effect.acquireRelease(
    Effect.tryPromise({
      try: async () => {
        const client = new PGlite()
        await client.exec(INITIAL_SQL)
        return { client, db: drizzle({ client }) }
      },
      catch: String
    }),
    ({ client }) => Effect.promise(() => client.close())
  )

it.effect("Better Auth signs up a user, enforces auth, and isolates notes by tenant via effect/rpc", () =>
  Effect.gen(function* () {
    const { db } = yield* makeTestDb()
    const auth = createAuth({
      db,
      secret: "test-secret-must-be-at-least-32-characters-long",
      baseURL: "http://localhost:3000"
    })

    const signUpA = yield* Effect.tryPromise({
      try: () =>
        auth.api.signUpEmail({
          body: {
            email: "alice@fieldnotes.test",
            password: "correct-horse-battery-staple",
            name: "Alice"
          },
          returnHeaders: true
        }),
      catch: String
    })

    const cookieA = signUpA.headers.get("set-cookie") ?? ""
    const headersA = new Headers({ cookie: cookieA })
    const userIdA = yield* requireSessionUserId(auth, headersA)
    expect(userIdA).toBe(signUpA.response.user.id)

    const unauthExit = yield* Effect.exit(requireSessionUserId(auth, new Headers()))
    expect(Exit.isFailure(unauthExit)).toBe(true)

    const signUpB = yield* Effect.tryPromise({
      try: () =>
        auth.api.signUpEmail({
          body: {
            email: "bob@fieldnotes.test",
            password: "another-strong-password-123",
            name: "Bob"
          }
        }),
      catch: String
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
    expect(Exit.isFailure(anonExit)).toBe(true)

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
    expect(Exit.isFailure(crossTenantExit)).toBe(true)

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
    expect(Exit.isFailure(staleExit)).toBe(true)

    const restored = yield* clientA["Notes.setArchived"]({
      id: "note-1",
      operationId: "op-restore-1",
      expectedRevision: 2,
      archived: false
    })
    expect(restored.archived).toBe(false)
    expect(restored.revision).toBe(3)

    const searchResult = yield* clientA["Notes.search"]({ query: "fence", includeArchived: false })
    expect(searchResult.total).toBe(1)
    expect(searchResult.matches[0]?.id).toBe("note-1")
  })
)

it.effect(
  "property: duplicate and reverse archive/edit sequences always converge to monotonic revisions",
  () =>
    Effect.gen(function* () {
      const { db } = yield* makeTestDb()
      const auth = createAuth({
        db,
        secret: "property-secret-must-be-at-least-32-characters",
        baseURL: "http://localhost:3000"
      })
      const user = yield* Effect.tryPromise({
        try: () =>
          auth.api.signUpEmail({
            body: { email: "prop@fieldnotes.test", password: "password-123456789", name: "Prop" }
          }),
        catch: String
      })

      const store = yield* NotesStore.pipe(Effect.provide(makeNotesStoreLayer(db)))
      const note = yield* store.create(user.user.id, {
        id: "prop-note",
        operationId: "prop-create",
        title: "Initial",
        bodyHtml: "<p>Initial</p>"
      })

      const commands = fc.sample(
        fc.record({
          kind: fc.constantFrom("update" as const, "archive" as const, "restore" as const),
          title: fc.constantFrom("Alpha", "Beta", "  Gamma  ")
        }),
        { seed: 42, numRuns: 15 }
      )

      let revision = note.revision
      for (const [index, cmd] of commands.entries()) {
        const opId = `prop-op-${index}`
        const next =
          cmd.kind === "update"
            ? yield* store.update(user.user.id, {
                id: note.id,
                operationId: opId,
                expectedRevision: revision,
                title: cmd.title,
                bodyHtml: `<p>${cmd.title.trim()}</p>`
              })
            : yield* store.setArchived(user.user.id, {
                id: note.id,
                operationId: opId,
                expectedRevision: revision,
                archived: cmd.kind === "archive"
              })
        expect(next.revision).toBe(revision + 1)

        // Immediate retry with the same opId is idempotent and does not bump revision.
        const replay =
          cmd.kind === "update"
            ? yield* store.update(user.user.id, {
                id: note.id,
                operationId: opId,
                expectedRevision: revision,
                title: cmd.title,
                bodyHtml: `<p>${cmd.title.trim()}</p>`
              })
            : yield* store.setArchived(user.user.id, {
                id: note.id,
                operationId: opId,
                expectedRevision: revision,
                archived: cmd.kind === "archive"
              })
        expect(replay).toEqual(next)
        revision = next.revision
      }
    })
)
