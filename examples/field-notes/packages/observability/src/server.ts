import type * as SentryCloudflare from "@sentry/cloudflare"
import { Effect } from "effect"
import { PostHog as PostHogNode } from "posthog-node"
import { scrubRecord } from "./index.ts"

export function createWorkerSentryOptions(
  dsn: string,
  environment: string
): SentryCloudflare.CloudflareOptions {
  return {
    dsn,
    environment,
    tracesSampleRate: 0.2,
    beforeSend(event) {
      if (event.extra) event.extra = scrubRecord(event.extra)
      return event
    }
  }
}

export const createServerAnalytics = (apiKey: string, host?: string) => {
  const client = new PostHogNode(apiKey, { host: host ?? "https://us.i.posthog.com" })
  return {
    capture: Effect.fn("Observability.capture")(function* (
      distinctId: string,
      event: string,
      properties: Readonly<Record<string, unknown>> = {}
    ) {
      yield* Effect.sync(() => {
        client.capture({
          distinctId,
          event,
          properties: scrubRecord(properties)
        })
      })
    }),
    shutdown: Effect.tryPromise({
      try: () => client.shutdown(),
      catch: String
    })
  }
}
