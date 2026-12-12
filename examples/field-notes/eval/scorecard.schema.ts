import { Schema } from "effect"

export const CheckResult = Schema.Struct({
  name: Schema.NonEmptyString,
  passed: Schema.Boolean,
  durationMs: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  summary: Schema.String
})
export type CheckResult = typeof CheckResult.Type

export const MutationProbeResult = Schema.Struct({
  id: Schema.NonEmptyString,
  targetFile: Schema.NonEmptyString,
  expectedGate: Schema.NonEmptyString,
  expectedPattern: Schema.NonEmptyString,
  killed: Schema.Boolean,
  matchedExpected: Schema.Boolean,
  durationMs: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  diagnosticSnippet: Schema.String
})
export type MutationProbeResult = typeof MutationProbeResult.Type

export const BundleMetrics = Schema.Struct({
  webJsGzipBytes: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  webCssGzipBytes: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  webTotalGzipBytes: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  desktopMainBytes: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0))
})
export type BundleMetrics = typeof BundleMetrics.Type

export const LatencyMetrics = Schema.Struct({
  optimisticInsertMeanMs: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  optimisticInsertP95Ms: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  optimisticUpdateMeanMs: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  optimisticUpdateP95Ms: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  budgetP95Ms: Schema.Finite.check(Schema.isGreaterThan(0))
})
export type LatencyMetrics = typeof LatencyMetrics.Type

export const EvaluationScorecard = Schema.Struct({
  schemaVersion: Schema.Literal(2),
  checks: Schema.Array(CheckResult),
  catalogDrift: Schema.Array(Schema.String),
  duplicatePackages: Schema.Array(Schema.String),
  mutations: Schema.Struct({
    total: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
    killed: Schema.Finite.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
    probes: Schema.Array(MutationProbeResult)
  }),
  bundle: BundleMetrics,
  latency: LatencyMetrics
})
export type EvaluationScorecard = typeof EvaluationScorecard.Type

// Deterministic baseline committed to git (no volatile timings or machine-specific paths).
export const EvaluationBaseline = Schema.Struct({
  schemaVersion: Schema.Literal(2),
  expectedChecks: Schema.Array(Schema.NonEmptyString),
  expectedMutationProbes: Schema.Array(Schema.NonEmptyString),
  bundle: BundleMetrics,
  maxWebGzipGrowthRatio: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(1)),
  maxOptimisticP95Ms: Schema.Finite.check(Schema.isGreaterThan(0))
})
export type EvaluationBaseline = typeof EvaluationBaseline.Type

export const decodeScorecard = Schema.decodeUnknownSync(EvaluationScorecard)
export const encodeScorecard = Schema.encodeSync(EvaluationScorecard)
export const decodeBaseline = Schema.decodeUnknownSync(EvaluationBaseline)
export const encodeBaseline = Schema.encodeSync(EvaluationBaseline)
