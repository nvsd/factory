import type { Hyperdrive, R2Bucket } from "@cloudflare/workers-types"
import { createWorkerSentryOptions } from "@field-notes/observability/server"
import * as Sentry from "@sentry/cloudflare"
import { Effect, Layer } from "effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
export { makeHyperdriveDrizzle, makeHyperdrivePgLayer } from "./db/client.ts"

export interface WorkerEnv {
  readonly HYPERDRIVE: Hyperdrive
  readonly ATTACHMENTS: R2Bucket
  readonly SENTRY_DSN?: string
  readonly ENVIRONMENT: string
}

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

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers)
  if (!headers.has("Strict-Transport-Security")) {
    headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
  }
  if (!headers.has("X-Content-Type-Options")) {
    headers.set("X-Content-Type-Options", "nosniff")
  }
  if (!headers.has("Referrer-Policy")) {
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin")
  }
  return new Response(response.body, { status: response.status, headers })
}

export const workerHandler = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const response = await healthWebHandler.handler(request)
    if (response.status !== 404) {
      const headers = new Headers(response.headers)
      headers.set("x-field-notes-env", env.ENVIRONMENT)
      return withSecurityHeaders(new Response(response.body, { status: response.status, headers }))
    }
    return withSecurityHeaders(Response.json({ error: "Not found" }, { status: 404 }))
  }
}

export default Sentry.withSentry(
  (env: WorkerEnv) =>
    env.SENTRY_DSN ? createWorkerSentryOptions(env.SENTRY_DSN, env.ENVIRONMENT) : undefined,
  workerHandler
)
