import * as PgClient from "@effect/sql-pg/PgClient"
import { PGlite } from "@electric-sql/pglite"
import * as EffectPostgres from "drizzle-orm/effect-postgres"
import type { PgAsyncDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core"
import { drizzle } from "drizzle-orm/pglite"
import { Effect, Redacted } from "effect"
import { INITIAL_SQL } from "./schema.ts"

export type FieldNotesDb = PgAsyncDatabase<PgQueryResultHKT>

export const makeHyperdrivePgLayer = (connectionString: string) =>
  PgClient.layer({ url: Redacted.make(connectionString) })

export const makeHyperdriveDrizzle = EffectPostgres.makeWithDefaults()

export const testPgliteDb = Effect.acquireRelease(
  Effect.tryPromise({
    try: () => {
      const client = new PGlite()
      return client.exec(INITIAL_SQL).then(() => {
        const db: FieldNotesDb = drizzle({ client })
        return { client, db }
      })
    },
    catch: String
  }),
  ({ client }) => Effect.promise(() => client.close())
)
