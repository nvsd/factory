import * as SentryReact from "@sentry/react"
import posthogBrowser from "posthog-js"
import { scrubRecord } from "./index.ts"

export interface WebTelemetryConfig {
  readonly sentryDsn?: string
  readonly posthogKey?: string
  readonly posthogHost?: string
  readonly environment: string
}

export function initWebTelemetry(config: WebTelemetryConfig): void {
  if (config.sentryDsn) {
    SentryReact.init({
      dsn: config.sentryDsn,
      environment: config.environment,
      beforeSend(event) {
        if (event.extra) event.extra = scrubRecord(event.extra)
        if (event.user?.email) delete event.user.email
        return event
      }
    })
  }
  if (config.posthogKey) {
    posthogBrowser.init(config.posthogKey, {
      api_host: config.posthogHost ?? "https://us.i.posthog.com",
      autocapture: false,
      capture_pageview: true
    })
  }
}

export function trackWebEvent(event: string, properties: Readonly<Record<string, unknown>> = {}): void {
  posthogBrowser.capture(event, scrubRecord(properties))
}
