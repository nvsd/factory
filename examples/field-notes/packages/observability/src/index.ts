import * as OtelTracer from "@effect/opentelemetry/OtelTracer"
import { Array as EffectArray, Record as EffectRecord, Schema, String as EffectString } from "effect"
import * as OtlpTracer from "effect/observability/OtlpTracer"

const SENSITIVE_KEY = /(?:password|secret|token|authorization|cookie|api[-_]?key|email)/iu
const EMAIL_VALUE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu

export const TelemetryValue = Schema.Json
export type TelemetryValue = typeof TelemetryValue.Type

export const TelemetryRecord = Schema.JsonObject
export type TelemetryRecord = typeof TelemetryRecord.Type

export const decodeTelemetryRecordOption = Schema.decodeUnknownOption(TelemetryRecord)

function isTelemetryArray(value: TelemetryValue): value is ReadonlyArray<TelemetryValue> {
  return EffectArray.isArray(value)
}

export function scrubValue(value: TelemetryValue): TelemetryValue {
  if (typeof value === "string") return EffectString.replace(value, EMAIL_VALUE, "[redacted-email]")
  if (isTelemetryArray(value)) return EffectArray.map(value, scrubValue)
  if (value !== null && typeof value === "object") {
    const out: Record<string, TelemetryValue> = {}
    for (const [key, entry] of EffectRecord.toEntries(value)) {
      out[key] = SENSITIVE_KEY.test(key) ? "[redacted]" : scrubValue(entry)
    }
    return out
  }
  return value
}

export function scrubRecord(record: TelemetryRecord): TelemetryRecord {
  const out: Record<string, TelemetryValue> = {}
  for (const [key, value] of EffectRecord.toEntries(record)) {
    out[key] = SENSITIVE_KEY.test(key) ? "[redacted]" : scrubValue(value)
  }
  return out
}

export const makeOtlpTracerLayer = (url: string, serviceName: string) =>
  OtlpTracer.layer({
    url,
    resource: { serviceName }
  })

export const globalOtelTracerProviderLayer = OtelTracer.layerGlobalProvider
