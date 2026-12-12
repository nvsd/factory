import { defineRule } from "@oxlint/plugins"
import * as Option from "effect/Option"

import { getPropertyName, isIdentifier, unwrapExpression } from "../utils.ts"

const BANNED_GLOBALS = new Set(["Buffer", "process"])

function bannedGlobalName(node: unknown): Option.Option<string> {
  const expr = unwrapExpression(node)
  if (Option.isNone(expr)) return Option.none()
  if (expr.value.type === "Identifier" && BANNED_GLOBALS.has(expr.value.name)) {
    return Option.some(expr.value.name)
  }
  if (expr.value.type === "MemberExpression") {
    const obj = unwrapExpression(expr.value.object)
    const prop = getPropertyName(expr.value.property)
    if (isIdentifier(obj, "globalThis") && Option.isSome(prop) && BANNED_GLOBALS.has(prop.value)) {
      return Option.some(prop.value)
    }
  }
  return Option.none()
}

export default defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow Node-only Buffer and process globals in runtime code so modules stay Cloudflare Workers compatible."
    }
  },
  create(context) {
    return {
      MemberExpression(node) {
        const name = bannedGlobalName(node.object)
        if (Option.isNone(name)) return
        context.report({
          node,
          message:
            name.value === "Buffer"
              ? "Do not use Node-only Buffer in runtime code. Use Web-standard Uint8Array, TextEncoder/TextDecoder, or btoa/atob."
              : "Do not read Node-only process globals in runtime code. Inject configuration via Effect Config or Cloudflare Worker env bindings."
        })
      }
    }
  }
})
