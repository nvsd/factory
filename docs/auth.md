# Authentication (OpenAuth)

Factory uses **OpenAuth (`@openauthjs/openauth`)** as a self-hosted, \$0-forever OAuth 2.0 / PKCE issuer running on Cloudflare Workers + KV—mirroring [OpenCode's OpenAuth implementation](https://github.com/anomalyco/opencode) (`packages/console/function/src/auth.ts` + `infra/console.ts`) and the [OpenAuth documentation](https://openauth.js.org/).

No Clerk, no Better Auth, and no duplicate `pg.Pool`—user persistence runs through your existing `drizzle-orm/effect-postgres` layer.

## Default Providers

Start every product with three providers:

| Provider | OpenAuth primitive | Use case |
| --- | --- | --- |
| **Google** | `GoogleProvider` (`@openauthjs/openauth/provider/google`) | One-click social sign-in (`scopes: ["openid", "email", "profile"]`). |
| **Email + Password** | Custom `CredentialsProvider` backed by `AuthUserStore` (Web Crypto PBKDF2-SHA256) | Standard accounts + programmatic parallel Playwright test provisioning. |
| **Email Code (OTP)** | `CodeProvider` (`@openauthjs/openauth/provider/code`) | Passwordless magic-code sign-in / email verification via your transactional email provider. |

Add additional OAuth/OIDC providers (`OidcProvider`, GitHub, Discord, etc.) only when the product calls for them.

## Architecture (OpenCode Mirror)

1. **Dedicated Auth Worker (`apps/server/src/runtime/authWorker.ts`)** — Deployed as `<app>-auth-<stage>` in `infra/cloud/alchemy.run.ts`, bound to:
   - `AUTH_STORAGE`: `Cloudflare.KV.Namespace` (`<app>-auth-storage-<stage>`) via `CloudflareStorage({ namespace: env.AUTH_STORAGE })` for signing keys, OAuth state, and refresh tokens.
   - `HYPERDRIVE`: PlanetScale Postgres connection for `hyperdriveAuthUserStoreLayer`.
   - Required provider secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, plus email-code delivery credentials) read via `Config.String` / `Config.Redacted`—never optional.
2. **Issuer & Subjects (`apps/server/src/domains/authIssuer.ts`)** — Defines `createSubjects({ user: Schema.toStandardSchemaV1(AuthUser) })` using Effect 4 Schema, fetches Google `userinfo` via Effect `HttpClient`, upserts accounts in `AuthUserStore`, and injects `runEffect` from the runtime edge so interior modules never call `Effect.runPromise` or `Effect.provide`.
3. **App Session Bridge (`apps/server/src/domains/auth.ts`)** — Mounted on `<app>-server-<stage>` (`apps/server/src/runtime/worker.ts`) using a Cloudflare **Service Binding** (`AUTH_API: authWorker`) + `AUTH_ISSUER_URL`:
   - `GET /api/auth/me` — verifies `HttpOnly` JWT access/refresh cookies (or `Authorization: Bearer`) via `@openauthjs/openauth/client` `client.verify(...)` with zero DB hits on authenticated API calls.
   - `GET /api/auth/login/google` & `GET /api/auth/callback` — standard OAuth 2.0 + PKCE flow.
   - `POST /api/auth/sign-up/email`, `POST /api/auth/sign-in/email`, `POST /api/auth/sign-out` — JSON + `HttpOnly` cookie endpoints backed by the same OpenAuth issuer and JWKS.
4. **Effect-native `AuthUserStore` (`packages/db/src/repos/auth.ts` + `authPg.ts`)** — Owns `"user"` and `"account"` tables via `drizzle-orm/effect-postgres`, PBKDF2-SHA256 password hashing (100k iterations, constant-time verify), plus `inMemoryAuthUserStoreLayer` and PGlite (`pglitePgClientLayer`) for local dev and tests.

## Local Dev & Parallel Playwright Testing

- `apps/server/src/runtime/local.ts` runs the exact same OpenAuth issuer in-process with `MemoryStorage()` and PGlite—no external KV or auth secrets required locally.
- Playwright personas provision isolated users via `POST /api/auth/sign-up/email`, capture the real `HttpOnly` JWT cookies into `storageState`, and clean up via `POST /api/auth/sign-out`.
