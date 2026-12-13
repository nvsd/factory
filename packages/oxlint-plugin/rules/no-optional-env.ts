import { defineRule, type ESTree } from "@oxlint/plugins"

import { effectCallName } from "../effectImports.ts"

const OPTIONAL_CONFIG_COMBINATORS = new Set(["option", "withDefault", "orElse", "orElseIf"])

function isEnvRoot(node: ESTree.Node | null | undefined): boolean {
  if (!node) return false
  if (node.type === "ChainExpression") return isEnvRoot(node.expression)
  if (node.type !== "MemberExpression") return false
  if (node.property.type !== "Identifier" || node.property.name !== "env") return false
  if (node.object.type === "Identifier" && (node.object.name === "process" || node.object.name === "Bun")) {
    return true
  }
  if (node.object.type === "MetaProperty") {
    return true
  }
  return false
}

function isEnvAccess(node: ESTree.Node | null | undefined): boolean {
  if (!node) return false
  if (node.type === "ChainExpression") return isEnvAccess(node.expression)
  return node.type === "MemberExpression" && isEnvRoot(node.object)
}

function isEnvPresenceTest(node: ESTree.Node | null | undefined): boolean {
  if (!node) return false
  if (isEnvAccess(node)) return true
  if (node.type === "UnaryExpression" && node.operator === "!") {
    return isEnvPresenceTest(node.argument)
  }
  if (
    node.type === "BinaryExpression" &&
    (node.operator === "===" || node.operator === "!==" || node.operator === "==" || node.operator === "!=")
  ) {
    return isEnvAccess(node.left) || isEnvAccess(node.right)
  }
  return false
}

function containsUndefinedType(node: ESTree.Node | null | undefined): boolean {
  if (!node) return false
  if (node.type === "TSTypeAnnotation") return containsUndefinedType(node.typeAnnotation)
  if (node.type === "TSUndefinedKeyword") return true
  if (node.type === "TSUnionType") {
    return node.types.some((member) => containsUndefinedType(member))
  }
  return false
}

const MESSAGE =
  "Optional environment variables are forbidden. Require every env var explicitly via Effect Config (or a required WorkerEnv field) and fail fast when missing."

export default defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid optional environment variables, fallback defaults on env reads, and optional fields on *Env types."
    }
  },
  create(context) {
    function checkEnvMembers(members: ReadonlyArray<ESTree.Node>) {
      for (const member of members) {
        if (member.type !== "TSPropertySignature") continue
        if (member.optional || containsUndefinedType(member.typeAnnotation)) {
          context.report({
            node: member,
            message: MESSAGE
          })
        }
      }
    }

    return {
      CallExpression(node) {
        const combinator = effectCallName(context.sourceCode, node, "Config")
        if (combinator !== undefined && OPTIONAL_CONFIG_COMBINATORS.has(combinator)) {
          context.report({
            node,
            message: `\`Config.${combinator}\` creates an optional environment variable. ${MESSAGE}`
          })
        }
      },

      LogicalExpression(node) {
        if ((node.operator === "??" || node.operator === "||") && isEnvAccess(node.left)) {
          context.report({ node, message: MESSAGE })
        }
      },

      IfStatement(node) {
        if (isEnvPresenceTest(node.test)) {
          context.report({ node, message: MESSAGE })
        }
      },

      ConditionalExpression(node) {
        if (isEnvPresenceTest(node.test)) {
          context.report({ node, message: MESSAGE })
        }
      },

      MemberExpression(node) {
        if (node.optional && isEnvRoot(node.object)) {
          context.report({ node, message: MESSAGE })
        }
      },

      TSInterfaceDeclaration(node) {
        if (/Env$/u.test(node.id.name)) {
          checkEnvMembers(node.body.body)
        }
      },

      TSTypeAliasDeclaration(node) {
        if (/Env$/u.test(node.id.name) && node.typeAnnotation.type === "TSTypeLiteral") {
          checkEnvMembers(node.typeAnnotation.members)
        }
      }
    }
  }
})
