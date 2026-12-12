import { UnauthorizedError } from "@field-notes/contracts"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { Effect } from "effect"
import { schema } from "./db/schema.ts"

export interface AuthConfig {
  readonly db: PgliteDatabase
  readonly secret: string
  readonly baseURL: string
}

export function createAuth(config: AuthConfig) {
  return betterAuth({
    secret: config.secret,
    baseURL: config.baseURL,
    database: drizzleAdapter(config.db, {
      provider: "pg",
      schema
    }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: true
    }
  })
}

export type AuthInstance = ReturnType<typeof createAuth>

export const requireSessionUserId = Effect.fn("Auth.requireSessionUserId")(function* (
  auth: AuthInstance,
  headers: Headers
) {
  const session = yield* Effect.tryPromise({
    try: () => auth.api.getSession({ headers }),
    catch: (cause) =>
      new UnauthorizedError({
        message: cause instanceof Error ? cause.message : "Session verification failed"
      })
  })
  if (!session?.user.id) {
    return yield* new UnauthorizedError({ message: "Sign in required" })
  }
  return session.user.id
})
