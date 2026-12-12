import type { Hyperdrive, R2Bucket } from "@cloudflare/workers-types"
import { createWorkerSentryOptions } from "@field-notes/observability/server"
import * as Sentry from "@sentry/cloudflare"

export interface WorkerEnv {
  readonly HYPERDRIVE: Hyperdrive
  readonly ATTACHMENTS: R2Bucket
  readonly SENTRY_DSN?: string
  readonly ENVIRONMENT: string
}

export const workerHandler = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        service: "field-notes",
        runtime: "cloudflare-workers",
        environment: env.ENVIRONMENT
      })
    }
    return Response.json({ error: "Not found" }, { status: 404 })
  }
}

export default Sentry.withSentry(
  (env: WorkerEnv) =>
    env.SENTRY_DSN ? createWorkerSentryOptions(env.SENTRY_DSN, env.ENVIRONMENT) : undefined,
  workerHandler
)
