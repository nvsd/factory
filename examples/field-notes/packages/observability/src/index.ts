import * as OtelTracer from "@effect/opentelemetry/OtelTracer"
import * as OtlpTracer from "effect/observability/OtlpTracer"

const SENSITIVE_KEY = /(?:password|secret|token|authorization|cookie|api[-_]?key|email)/iu
const EMAIL_VALUE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu

export function scrubValue(value: unknown): unknown {
  if (typeof value === "string") return value.replace(EMAIL_VALUE, "[redacted-email]")
  if (Array.isArray(value)) return value.map(scrubValue)
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value)) {
      out[key] = SENSITIVE_KEY.test(key) ? "[redacted]" : scrubValue(entry)
    }
    return out
  }
  return value
}

export function scrubRecord(record: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(record)) {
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
