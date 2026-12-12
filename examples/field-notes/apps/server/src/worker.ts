import type { Hyperdrive, R2Bucket } from "@cloudflare/workers-types"
import * as PgClient from "@effect/sql-pg/PgClient"
import { createWorkerSentryOptions } from "@field-notes/observability/server"
import * as Sentry from "@sentry/cloudflare"
import * as EffectPostgres from "drizzle-orm/effect-postgres"
import { Effect, Layer, Redacted } from "effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

export interface WorkerEnv {
  readonly HYPERDRIVE: Hyperdrive
  readonly ATTACHMENTS: R2Bucket
  readonly SENTRY_DSN?: string
  readonly ENVIRONMENT: string
}

export const makeHyperdrivePgLayer = (connectionString: string) =>
  PgClient.layer({ url: Redacted.make(connectionString) })

export const makeHyperdriveDrizzle = EffectPostgres.makeWithDefaults()

const HealthRouteLive = HttpRouter.add(
  "GET",
  "/api/health",
  Effect.succeed(
    HttpServerResponse.jsonUnsafe({
      ok: true,
      service: "field-notes",
      runtime: "cloudflare-workers"
    })
  )
).pipe(Layer.provide(HttpServer.layerServices))

const healthWebHandler = HttpRouter.toWebHandler(HealthRouteLive, { disableLogger: true })

export const workerHandler = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const response = await healthWebHandler.handler(request)
    if (response.status !== 404) {
      const headers = new Headers(response.headers)
      headers.set("x-field-notes-env", env.ENVIRONMENT)
      return new Response(response.body, { status: response.status, headers })
    }
    return Response.json({ error: "Not found" }, { status: 404 })
  }
}

export default Sentry.withSentry(
  (env: WorkerEnv) =>
    env.SENTRY_DSN ? createWorkerSentryOptions(env.SENTRY_DSN, env.ENVIRONMENT) : undefined,
  workerHandler
)
