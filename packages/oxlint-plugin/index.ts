import { definePlugin } from "@oxlint/plugins"

import namespaceNodeImports from "./rules/namespace-node-imports.ts"
import noChainedTypeAssertions from "./rules/no-chained-type-assertions.ts"
import noDomTestEnvironment from "./rules/no-dom-test-environment.ts"
import noEffectRunInModules from "./rules/no-effect-run-in-modules.ts"
import noEmDashCopy from "./rules/no-em-dash-copy.ts"
import noFrameWaitsInBrowserTests from "./rules/no-frame-waits-in-browser-tests.ts"
import noHandwrittenDomainTypes from "./rules/no-handwritten-domain-types.ts"
import noHooklessUseFunction from "./rules/no-hookless-use-function.ts"
import noInlineSchemaCompile from "./rules/no-inline-schema-compile.ts"
import noKnownValueWidening from "./rules/no-known-value-widening.ts"
import noLowValueComments from "./rules/no-low-value-comments.ts"
import noManualEffectErrorTag from "./rules/no-manual-effect-error-tag.ts"
import noManualEffectRuntimeInTests from "./rules/no-manual-effect-runtime-in-tests.ts"
import noManualMemo from "./rules/no-manual-memo.ts"
import noManualTagComparison from "./rules/no-manual-tag-comparison.ts"
import noManualTaggedConstruction from "./rules/no-manual-tagged-construction.ts"
import noMockSoupInTests from "./rules/no-mock-soup-in-tests.ts"
import noNativeTitleTooltip from "./rules/no-native-title-tooltip.ts"
import noNodeGlobalsInRuntime from "./rules/no-node-globals-in-runtime.ts"
import noObjectParameters from "./rules/no-object-parameters.ts"
import noOptionalEnv from "./rules/no-optional-env.ts"
import noOutsetStateIndicators from "./rules/no-outset-state-indicators.ts"
import noPollingLoopInTests from "./rules/no-polling-loop-in-tests.ts"
import noRawResizeObserver from "./rules/no-raw-resize-observer.ts"
import noRealTimeWaitInTests from "./rules/no-real-time-wait-in-tests.ts"
import noReduceAccumulatorCopy from "./rules/no-reduce-accumulator-copy.ts"
import noServiceConstructorImports from "./rules/no-service-constructor-imports.ts"
import noSparklesIcon from "./rules/no-sparkles-icon.ts"
import noTestInLoop from "./rules/no-test-in-loop.ts"
import noTestTimeoutOrUnreasonedSkip from "./rules/no-test-timeout-or-unreasoned-skip.ts"
import noUnboundedRetry from "./rules/no-unbounded-retry.ts"
import noUnknownParameters from "./rules/no-unknown-parameters.ts"
import noUnknownReturns from "./rules/no-unknown-returns.ts"
import noUnknownTypeAliases from "./rules/no-unknown-type-aliases.ts"
import noUnreasonedStateSync from "./rules/no-unreasoned-state-sync.ts"
import noUnsafeDictionaryType from "./rules/no-unsafe-dictionary-type.ts"
import noUnscopedHas from "./rules/no-unscoped-has.ts"
import noWallClockInTests from "./rules/no-wall-clock-in-tests.ts"
import noWidenThenAssert from "./rules/no-widen-then-assert.ts"
import preferCatchTags from "./rules/prefer-catch-tags.ts"
import preferEffectFn from "./rules/prefer-effect-fn.ts"
import preferEffectMatch from "./rules/prefer-effect-match.ts"
import preferRedactedConfig from "./rules/prefer-redacted-config.ts"
import requireCenteredScrollGutter from "./rules/require-centered-scroll-gutter.ts"
import requireDisposableRender from "./rules/require-disposable-render.ts"
import requireErrorCause from "./rules/require-error-cause.ts"
import requireSafetyCommentForTypeAssertion from "./rules/require-safety-comment-for-type-assertion.ts"
import requireSuppressionReason from "./rules/require-suppression-reason.ts"

export default definePlugin({
  meta: {
    name: "factory"
  },
  rules: {
    "namespace-node-imports": namespaceNodeImports,
    "no-chained-type-assertions": noChainedTypeAssertions,
    "no-dom-test-environment": noDomTestEnvironment,
    "no-effect-run-in-modules": noEffectRunInModules,
    "no-em-dash-copy": noEmDashCopy,
    "no-frame-waits-in-browser-tests": noFrameWaitsInBrowserTests,
    "no-handwritten-domain-types": noHandwrittenDomainTypes,
    "no-hookless-use-function": noHooklessUseFunction,
    "no-inline-schema-compile": noInlineSchemaCompile,
    "no-known-value-widening": noKnownValueWidening,
    "no-low-value-comments": noLowValueComments,
    "no-manual-effect-error-tag": noManualEffectErrorTag,
    "no-manual-effect-runtime-in-tests": noManualEffectRuntimeInTests,
    "no-manual-memo": noManualMemo,
    "no-manual-tag-comparison": noManualTagComparison,
    "no-manual-tagged-construction": noManualTaggedConstruction,
    "no-mock-soup-in-tests": noMockSoupInTests,
    "no-native-title-tooltip": noNativeTitleTooltip,
    "no-node-globals-in-runtime": noNodeGlobalsInRuntime,
    "no-object-parameters": noObjectParameters,
    "no-optional-env": noOptionalEnv,
    "no-outset-state-indicators": noOutsetStateIndicators,
    "no-polling-loop-in-tests": noPollingLoopInTests,
    "no-raw-resize-observer": noRawResizeObserver,
    "no-real-time-wait-in-tests": noRealTimeWaitInTests,
    "no-reduce-accumulator-copy": noReduceAccumulatorCopy,
    "no-service-constructor-imports": noServiceConstructorImports,
    "no-sparkles-icon": noSparklesIcon,
    "no-test-in-loop": noTestInLoop,
    "no-test-timeout-or-unreasoned-skip": noTestTimeoutOrUnreasonedSkip,
    "no-unbounded-retry": noUnboundedRetry,
    "no-unknown-parameters": noUnknownParameters,
    "no-unknown-returns": noUnknownReturns,
    "no-unknown-type-aliases": noUnknownTypeAliases,
    "no-unreasoned-state-sync": noUnreasonedStateSync,
    "no-unsafe-dictionary-type": noUnsafeDictionaryType,
    "no-unscoped-has": noUnscopedHas,
    "no-wall-clock-in-tests": noWallClockInTests,
    "no-widen-then-assert": noWidenThenAssert,
    "prefer-catch-tags": preferCatchTags,
    "prefer-effect-fn": preferEffectFn,
    "prefer-effect-match": preferEffectMatch,
    "prefer-redacted-config": preferRedactedConfig,
    "require-centered-scroll-gutter": requireCenteredScrollGutter,
    "require-disposable-render": requireDisposableRender,
    "require-error-cause": requireErrorCause,
    "require-safety-comment-for-type-assertion": requireSafetyCommentForTypeAssertion,
    "require-suppression-reason": requireSuppressionReason
  }
})
