import { UnauthorizedError } from "@field-notes/contracts"
import { issuer } from "@openauthjs/openauth"
import { createClient } from "@openauthjs/openauth/client"
import type { Provider } from "@openauthjs/openauth/provider/provider"
import { MemoryStorage } from "@openauthjs/openauth/storage/memory"
import { createSubjects } from "@openauthjs/openauth/subject"
import { and, eq } from "drizzle-orm"
import { Array as EffectArray, DateTime, Effect, Option, Schema, String as EffectString } from "effect"
import type { FieldNotesDb } from "./db/client.ts"
import { account, user } from "./db/schema.ts"

export const ACCESS_TOKEN_COOKIE = "field_notes_access_token"
export const REFRESH_TOKEN_COOKIE = "field_notes_refresh_token"
const FIELD_NOTES_CLIENT_ID = "field-notes-web"
const PBKDF2_ITERATIONS = 100_000
const SALT_BYTES = 16
const DERIVED_BITS = 256
const textEncoder = new TextEncoder()

const FieldNotesDbSchema = Schema.declare<FieldNotesDb>(
  (input): input is FieldNotesDb => typeof input === "object" && input !== null
)

export const AuthConfig = Schema.Struct({
  db: FieldNotesDbSchema,
  secret: Schema.NonEmptyString,
  baseURL: Schema.NonEmptyString
})
export type AuthConfig = typeof AuthConfig.Type

export const AuthSubjectUser = Schema.Struct({
  id: Schema.NonEmptyString,
  email: Schema.NonEmptyString,
  name: Schema.String
})
export type AuthSubjectUser = typeof AuthSubjectUser.Type

export const AuthTokenResponse = Schema.Struct({
  access_token: Schema.NonEmptyString,
  refresh_token: Schema.NonEmptyString
})
export type AuthTokenResponse = typeof AuthTokenResponse.Type

export const EmailPasswordSignUpInput = Schema.Struct({
  email: Schema.NonEmptyString,
  password: Schema.NonEmptyString,
  name: Schema.String
})
export type EmailPasswordSignUpInput = typeof EmailPasswordSignUpInput.Type

export const EmailPasswordSignInInput = Schema.Struct({
  email: Schema.NonEmptyString,
  password: Schema.NonEmptyString
})
export type EmailPasswordSignInInput = typeof EmailPasswordSignInInput.Type

const RequestTokens = Schema.Struct({
  accessToken: Schema.optional(Schema.String),
  refreshToken: Schema.optional(Schema.String)
})
type RequestTokens = typeof RequestTokens.Type

export const authSubjects = createSubjects({
  user: Schema.toStandardSchemaV1(AuthSubjectUser)
})

const decodeSubjectUserPromise = Schema.decodeUnknownPromise(AuthSubjectUser)
const decodeAuthTokenResponse = Schema.decodeUnknownEffect(Schema.fromJsonString(AuthTokenResponse))

function toHex(bytes: Uint8Array): string {
  return EffectArray.join(
    EffectArray.map(Array.from(bytes), (b) => EffectString.padStart(b.toString(16), 2, "0")),
    ""
  )
}

function fromHex(hex: string): Option.Option<Uint8Array<ArrayBuffer>> {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/iu.test(hex)) {
    return Option.none()
  }
  const buffer = new ArrayBuffer(hex.length / 2)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(EffectString.slice(hex, i * 2, i * 2 + 2), 16)
  }
  return Option.some(bytes)
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  }
  return diff === 0
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  return timingSafeEqualBytes(textEncoder.encode(a), textEncoder.encode(b))
}

function randomId(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hex = toHex(bytes)
  return `${EffectString.slice(hex, 0, 8)}-${EffectString.slice(hex, 8, 12)}-${EffectString.slice(hex, 12, 16)}-${EffectString.slice(hex, 16, 20)}-${EffectString.slice(hex, 20)}`
}

export function hashPassword(password: string): Effect.Effect<string, UnauthorizedError> {
  return Effect.tryPromise({
    try: () => {
      const saltBuffer = new ArrayBuffer(SALT_BYTES)
      const salt = new Uint8Array(saltBuffer)
      crypto.getRandomValues(salt)
      return crypto.subtle
        .importKey("raw", textEncoder.encode(password), "PBKDF2", false, ["deriveBits"])
        .then((keyMaterial) =>
          crypto.subtle.deriveBits(
            { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
            keyMaterial,
            DERIVED_BITS
          )
        )
        .then((bits) => `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(bits))}`)
    },
    catch: (cause) =>
      new UnauthorizedError({
        message: cause instanceof Error ? cause.message : "Password hashing failed"
      })
  })
}

export function verifyPassword(password: string, stored: string): Effect.Effect<boolean, UnauthorizedError> {
  const parts = EffectString.split(stored, "$")
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") {
    return Effect.succeed(false)
  }
  const iterations = Number(parts[1])
  if (!Number.isInteger(iterations) || iterations < 1) {
    return Effect.succeed(false)
  }
  const salt = fromHex(parts[2] ?? "")
  const expected = fromHex(parts[3] ?? "")
  if (Option.isNone(salt) || Option.isNone(expected)) {
    return Effect.succeed(false)
  }
  return Effect.tryPromise({
    try: () =>
      crypto.subtle
        .importKey("raw", textEncoder.encode(password), "PBKDF2", false, ["deriveBits"])
        .then((keyMaterial) =>
          crypto.subtle.deriveBits(
            { name: "PBKDF2", hash: "SHA-256", salt: salt.value, iterations },
            keyMaterial,
            DERIVED_BITS
          )
        )
        .then((bits) => timingSafeEqualBytes(new Uint8Array(bits), expected.value)),
    catch: (cause) =>
      new UnauthorizedError({
        message: cause instanceof Error ? cause.message : "Password verification failed"
      })
  })
}

function buildAuthCookieHeaders(tokens: AuthTokenResponse): Headers {
  const headers = new Headers()
  headers.append(
    "set-cookie",
    `${ACCESS_TOKEN_COOKIE}=${encodeURIComponent(tokens.access_token)}; Path=/; HttpOnly; SameSite=Lax`
  )
  headers.append(
    "set-cookie",
    `${REFRESH_TOKEN_COOKIE}=${encodeURIComponent(tokens.refresh_token)}; Path=/; HttpOnly; SameSite=Lax`
  )
  return headers
}

function parseCookieTokens(cookieHeader: string): RequestTokens {
  let accessToken: string | undefined
  let refreshToken: string | undefined
  for (const segment of EffectString.split(cookieHeader, /[;,]/u)) {
    const trimmed = EffectString.trim(segment)
    const eqIndex = EffectString.indexOf(trimmed, "=")
    if (Option.isNone(eqIndex) || eqIndex.value <= 0) continue
    const name = EffectString.trim(EffectString.slice(trimmed, 0, eqIndex.value))
    const rawValue = EffectString.trim(EffectString.slice(trimmed, eqIndex.value + 1))
    if (name === ACCESS_TOKEN_COOKIE && rawValue.length > 0) {
      accessToken = decodeURIComponent(rawValue)
    } else if (name === REFRESH_TOKEN_COOKIE && rawValue.length > 0) {
      refreshToken = decodeURIComponent(rawValue)
    }
  }
  return { accessToken, refreshToken }
}

function extractRequestTokens(headers: Headers): RequestTokens {
  const cookieHeader = headers.get("cookie") ?? ""
  const fromCookies = parseCookieTokens(cookieHeader)
  const authHeader = headers.get("authorization")
  if (authHeader && /^bearer\s+/iu.test(authHeader)) {
    const bearer = EffectString.trim(EffectString.replace(authHeader, /^bearer\s+/iu, ""))
    if (bearer.length > 0) {
      return { accessToken: bearer, refreshToken: fromCookies.refreshToken }
    }
  }
  return fromCookies
}

const registerEmailUser = Effect.fn("Auth.registerEmailUser")(function* (
  db: FieldNotesDb,
  input: EmailPasswordSignUpInput
) {
  const normalizedEmail = EffectString.toLowerCase(EffectString.trim(input.email))
  const existing = yield* Effect.tryPromise({
    try: () => db.select({ id: user.id }).from(user).where(eq(user.email, normalizedEmail)),
    catch: (cause) =>
      new UnauthorizedError({
        message: cause instanceof Error ? cause.message : "Failed to look up user"
      })
  })
  if (existing.length > 0) {
    return yield* new UnauthorizedError({ message: "Email already registered" })
  }

  const userId = randomId()
  const accountRowId = randomId()
  const passwordHash = yield* hashPassword(input.password)
  const now = yield* DateTime.nowAsDate

  yield* Effect.tryPromise({
    try: () =>
      db.transaction((tx) =>
        tx
          .insert(user)
          .values({
            id: userId,
            name: EffectString.trim(input.name) || normalizedEmail,
            email: normalizedEmail,
            emailVerified: false,
            createdAt: now,
            updatedAt: now
          })
          .then(() =>
            tx.insert(account).values({
              id: accountRowId,
              accountId: userId,
              providerId: "credentials",
              userId,
              password: passwordHash,
              createdAt: now,
              updatedAt: now
            })
          )
      ),
    catch: (cause) =>
      new UnauthorizedError({
        message: cause instanceof Error ? cause.message : "Failed to create user account"
      })
  })

  return {
    id: userId,
    email: normalizedEmail,
    name: EffectString.trim(input.name) || normalizedEmail
  } satisfies AuthSubjectUser
})

const verifyEmailUser = Effect.fn("Auth.verifyEmailUser")(function* (
  db: FieldNotesDb,
  input: EmailPasswordSignInInput
) {
  const normalizedEmail = EffectString.toLowerCase(EffectString.trim(input.email))
  const users = yield* Effect.tryPromise({
    try: () => db.select().from(user).where(eq(user.email, normalizedEmail)),
    catch: (cause) =>
      new UnauthorizedError({
        message: cause instanceof Error ? cause.message : "Failed to look up user"
      })
  })
  const foundUser = users[0]
  if (!foundUser) {
    return yield* new UnauthorizedError({ message: "Invalid email or password" })
  }

  const accounts = yield* Effect.tryPromise({
    try: () =>
      db
        .select()
        .from(account)
        .where(and(eq(account.userId, foundUser.id), eq(account.providerId, "credentials"))),
    catch: (cause) =>
      new UnauthorizedError({
        message: cause instanceof Error ? cause.message : "Failed to look up credentials"
      })
  })
  const foundAccount = accounts[0]
  if (!foundAccount?.password) {
    return yield* new UnauthorizedError({ message: "Invalid email or password" })
  }

  const valid = yield* verifyPassword(input.password, foundAccount.password)
  if (!valid) {
    return yield* new UnauthorizedError({ message: "Invalid email or password" })
  }

  return {
    id: foundUser.id,
    email: foundUser.email,
    name: foundUser.name
  } satisfies AuthSubjectUser
})

export function createAuth(config: AuthConfig) {
  const issuerOrigin = new URL(config.baseURL).origin

  const credentialsProvider: Provider<AuthSubjectUser> = {
    type: "credentials",
    init() {},
    client(input) {
      if (!timingSafeEqualStrings(input.clientSecret, config.secret)) {
        return Promise.reject(new UnauthorizedError({ message: "Invalid OpenAuth client credentials" }))
      }
      return decodeSubjectUserPromise(input.params)
    }
  }

  const app = issuer({
    storage: MemoryStorage(),
    subjects: authSubjects,
    providers: {
      credentials: credentialsProvider
    },
    success(ctx, value) {
      return ctx.subject(
        "user",
        { id: value.id, email: value.email, name: value.name },
        { subject: value.id }
      )
    }
  })

  const client = createClient({
    clientID: FIELD_NOTES_CLIENT_ID,
    issuer: issuerOrigin,
    fetch: (url: string | URL | Request, init?: RequestInit) =>
      Promise.resolve(app.fetch(new Request(url, init)))
  })

  const mintTokens = Effect.fn("Auth.mintTokens")(function* (subjectUser: AuthSubjectUser) {
    const form = new URLSearchParams({
      grant_type: "client_credentials",
      provider: "credentials",
      client_id: FIELD_NOTES_CLIENT_ID,
      client_secret: config.secret,
      id: subjectUser.id,
      email: subjectUser.email,
      name: subjectUser.name
    })
    const tokenResponse = yield* Effect.tryPromise({
      try: () =>
        Promise.resolve(
          app.fetch(
            new Request(`${issuerOrigin}/token`, {
              method: "POST",
              headers: { "content-type": "application/x-www-form-urlencoded" },
              body: form.toString()
            })
          )
        ),
      catch: (cause) =>
        new UnauthorizedError({
          message: cause instanceof Error ? cause.message : "OpenAuth token request failed"
        })
    })
    if (!tokenResponse.ok) {
      return yield* new UnauthorizedError({
        message: `OpenAuth token issuance failed (${tokenResponse.status})`
      })
    }
    const rawBody = yield* Effect.tryPromise({
      try: () => tokenResponse.text(),
      catch: (cause) =>
        new UnauthorizedError({
          message: cause instanceof Error ? cause.message : "Failed to read OpenAuth token response"
        })
    })
    const tokens = yield* decodeAuthTokenResponse(rawBody).pipe(
      Effect.mapError(
        (cause) => new UnauthorizedError({ message: `Invalid OpenAuth token response: ${String(cause)}` })
      )
    )
    return {
      user: subjectUser,
      tokens,
      headers: buildAuthCookieHeaders(tokens)
    }
  })

  const signUpEmail = Effect.fn("Auth.signUpEmail")(function* (input: EmailPasswordSignUpInput) {
    const created = yield* registerEmailUser(config.db, input)
    return yield* mintTokens(created)
  })

  const signInEmail = Effect.fn("Auth.signInEmail")(function* (input: EmailPasswordSignInInput) {
    const verifiedUser = yield* verifyEmailUser(config.db, input)
    return yield* mintTokens(verifiedUser)
  })

  return {
    app,
    client,
    signUpEmail,
    signInEmail
  }
}

export type AuthInstance = ReturnType<typeof createAuth>

export const requireSessionUserId = Effect.fn("Auth.requireSessionUserId")(function* (
  auth: AuthInstance,
  headers: Headers
) {
  const { accessToken, refreshToken } = extractRequestTokens(headers)
  if (!accessToken) {
    return yield* new UnauthorizedError({ message: "Sign in required" })
  }
  const verified = yield* Effect.tryPromise({
    try: () =>
      auth.client.verify(authSubjects, accessToken, refreshToken ? { refresh: refreshToken } : undefined),
    catch: (cause) =>
      new UnauthorizedError({
        message: cause instanceof Error ? cause.message : "Session verification failed"
      })
  })
  if (verified.err || verified.subject.type !== "user" || !verified.subject.properties.id) {
    return yield* new UnauthorizedError({ message: "Sign in required" })
  }
  return verified.subject.properties.id
})
