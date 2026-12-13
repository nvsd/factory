import * as SentryReact from "@sentry/react"
import { Option, Schema } from "effect"
import posthogBrowser from "posthog-js"
import { decodeTelemetryRecordOption, scrubRecord, type TelemetryRecord } from "./index.ts"

export const WebTelemetryConfig = Schema.Struct({
  sentryDsn: Schema.String,
  posthogKey: Schema.String,
  posthogHost: Schema.String,
  environment: Schema.String
})
export type WebTelemetryConfig = typeof WebTelemetryConfig.Type

export function initWebTelemetry(config: WebTelemetryConfig): void {
  SentryReact.init({
    dsn: config.sentryDsn,
    environment: config.environment,
    beforeSend(event) {
      if (event.extra) {
        const parsed = decodeTelemetryRecordOption(event.extra)
        event.extra = Option.isSome(parsed) ? scrubRecord(parsed.value) : { redacted: "[non-json-extra]" }
      }
      if (event.user?.email) delete event.user.email
      return event
    }
  })
  posthogBrowser.init(config.posthogKey, {
    api_host: config.posthogHost,
    autocapture: false,
    capture_pageview: true
  })
}

export function trackWebEvent(event: string, properties: TelemetryRecord = {}): void {
  posthogBrowser.capture(event, scrubRecord(properties))
}
