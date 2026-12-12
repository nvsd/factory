import { definePlugin } from "@oxlint/plugins"

import noHooklessUseFunction from "./rules/no-hookless-use-function.ts"
import noInlineSchemaCompile from "./rules/no-inline-schema-compile.ts"
import noLowValueComments from "./rules/no-low-value-comments.ts"
import noManualMemo from "./rules/no-manual-memo.ts"
import noMockSoupInTests from "./rules/no-mock-soup-in-tests.ts"
import noNativeTitleTooltip from "./rules/no-native-title-tooltip.ts"
import noPollingLoopInTests from "./rules/no-polling-loop-in-tests.ts"
import noRealTimeWaitInTests from "./rules/no-real-time-wait-in-tests.ts"
import noTestInLoop from "./rules/no-test-in-loop.ts"
import noTestTimeoutOrUnreasonedSkip from "./rules/no-test-timeout-or-unreasoned-skip.ts"
import noUnboundedRetry from "./rules/no-unbounded-retry.ts"
import noUnreasonedStateSync from "./rules/no-unreasoned-state-sync.ts"
import noWallClockInTests from "./rules/no-wall-clock-in-tests.ts"
import preferCatchTags from "./rules/prefer-catch-tags.ts"
import preferEffectFn from "./rules/prefer-effect-fn.ts"
import preferRedactedConfig from "./rules/prefer-redacted-config.ts"
import requireErrorCause from "./rules/require-error-cause.ts"
import requireSuppressionReason from "./rules/require-suppression-reason.ts"

export default definePlugin({
  meta: {
    name: "factory"
  },
  rules: {
    "no-hookless-use-function": noHooklessUseFunction,
    "no-inline-schema-compile": noInlineSchemaCompile,
    "no-low-value-comments": noLowValueComments,
    "no-manual-memo": noManualMemo,
    "no-mock-soup-in-tests": noMockSoupInTests,
    "no-native-title-tooltip": noNativeTitleTooltip,
    "no-polling-loop-in-tests": noPollingLoopInTests,
    "no-real-time-wait-in-tests": noRealTimeWaitInTests,
    "no-test-in-loop": noTestInLoop,
    "no-test-timeout-or-unreasoned-skip": noTestTimeoutOrUnreasonedSkip,
    "no-unbounded-retry": noUnboundedRetry,
    "no-unreasoned-state-sync": noUnreasonedStateSync,
    "no-wall-clock-in-tests": noWallClockInTests,
    "prefer-catch-tags": preferCatchTags,
    "prefer-effect-fn": preferEffectFn,
    "prefer-redacted-config": preferRedactedConfig,
    "require-error-cause": requireErrorCause,
    "require-suppression-reason": requireSuppressionReason
  }
})
