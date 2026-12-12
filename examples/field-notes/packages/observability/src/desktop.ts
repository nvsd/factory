import * as SentryElectron from "@sentry/electron/main"
import { scrubRecord } from "./index.ts"

export function initDesktopTelemetry(dsn: string, environment: string): void {
  SentryElectron.init({
    dsn,
    environment,
    beforeSend(event) {
      if (event.extra) event.extra = scrubRecord(event.extra)
      return event
    }
  })
}
