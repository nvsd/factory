import { defineRule } from "@oxlint/plugins"
import * as Option from "effect/Option"

import { getPropertyName, isIdentifier, unwrapExpression } from "../utils.ts"

const TEST_FILE_PATTERN = /\.(?:test|spec)\.[cm]?[jt]sx?$/u

const EFFECT_RUNTIME_METHODS = new Set([
  "runCallback",
  "runCallbackWith",
  "runFork",
  "runForkWith",
  "runPromise",
  "runPromiseExit",
  "runPromiseExitWith",
  "runPromiseWith",
  "runSync",
  "runSyncExit",
  "runSyncExitWith",
  "runSyncWith"
])

function manualRunnerName(callee: unknown): Option.Option<string> {
  const expression = unwrapExpression(callee)
  if (Option.isNone(expression) || expression.value.type !== "MemberExpression") {
    return Option.none()
  }

  const object = unwrapExpression(expression.value.object)
  const property = getPropertyName(expression.value.property)
  if (Option.isNone(property)) return Option.none()

  if (isIdentifier(object, "Effect") && EFFECT_RUNTIME_METHODS.has(property.value)) {
    return Option.some(`Effect.${property.value}`)
  }

  if (isIdentifier(object, "ManagedRuntime") && property.value === "make") {
    return Option.some("ManagedRuntime.make")
  }

  return Option.none()
}

export default defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow calling Effect.run* or ManagedRuntime.make inside library/service modules and tests; compose Effect and execute once at the runtime edge."
    }
  },
  create(context) {
    const isTest = TEST_FILE_PATTERN.test(context.filename)
    return {
      CallExpression(node) {
        const runner = manualRunnerName(node.callee)
        if (Option.isNone(runner)) return

        context.report({
          node: node.callee,
          message: isTest
            ? `Do not call ${runner.value} in tests. Use @effect/vitest with it.effect(...) and test layers instead.`
            : `Do not call ${runner.value} inside interior modules. Return Effect<A, E, R> and execute once at the runtime edge.`
        })
      }
    }
  }
})
