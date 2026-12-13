import * as SentryElectron from "@sentry/electron/main"
import { Option } from "effect"
import { decodeTelemetryRecordOption, scrubRecord } from "./index.ts"

export function initDesktopTelemetry(dsn: string, environment: string): void {
  SentryElectron.init({
    dsn,
    environment,
    beforeSend(event) {
      if (event.extra) {
        const parsed = decodeTelemetryRecordOption(event.extra)
        event.extra = Option.isSome(parsed) ? scrubRecord(parsed.value) : { redacted: "[non-json-extra]" }
      }
      return event
    }
  })
}
