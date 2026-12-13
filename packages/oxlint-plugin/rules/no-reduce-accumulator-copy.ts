import { defineRule, type ESTree, type Scope, type SourceCode, type Variable } from "@oxlint/plugins"

const ARRAY_TRANSFORM_METHODS = new Set([
  "map",
  "filter",
  "flatMap",
  "slice",
  "concat",
  "toSorted",
  "toReversed",
  "toSpliced"
])
const ARRAY_COPY_METHODS = new Set(["concat", "slice", "toSpliced", "toSorted", "toReversed", "with"])

function unwrapArrayExpression(node: ESTree.Node): ESTree.Node {
  let current = node
  while (
    current.type === "ParenthesizedExpression" ||
    current.type === "ChainExpression" ||
    current.type === "TSAsExpression" ||
    current.type === "TSTypeAssertion" ||
    current.type === "TSNonNullExpression" ||
    current.type === "TSSatisfiesExpression"
  ) {
    current = current.expression
  }
  return current
}

function resolveArrayBinding(sourceCode: SourceCode, node: ESTree.Node): Variable | null {
  const unwrapped = unwrapArrayExpression(node)
  if (unwrapped.type !== "Identifier") return null
  let scope: Scope | null = sourceCode.getScope(unwrapped)
  while (scope !== null) {
    const variable = scope.set.get(unwrapped.name)
    if (variable !== undefined) return variable
    scope = scope.upper
  }
  return null
}

function arrayMethodTarget(
  node: ESTree.Node
): { readonly name: string; readonly object: ESTree.Node } | null {
  const unwrapped = unwrapArrayExpression(node)
  if (unwrapped.type !== "MemberExpression") return null
  const property = unwrapped.property
  if (!unwrapped.computed && property.type === "Identifier") {
    return { name: property.name, object: unwrapped.object }
  }
  if (unwrapped.computed && property.type === "Literal" && typeof property.value === "string") {
    return { name: property.value, object: unwrapped.object }
  }
  return null
}

function isArrayAnnotation(type: ESTree.TSType): boolean {
  if (type.type === "TSArrayType" || type.type === "TSTupleType") return true
  if (type.type === "TSParenthesizedType") return isArrayAnnotation(type.typeAnnotation)
  if (type.type === "TSTypeOperator" && type.operator === "readonly") {
    return isArrayAnnotation(type.typeAnnotation)
  }
  return (
    type.type === "TSTypeReference" &&
    type.typeName.type === "Identifier" &&
    (type.typeName.name === "Array" || type.typeName.name === "ReadonlyArray")
  )
}

function isKnownArrayExpression(
  sourceCode: SourceCode,
  node: ESTree.Node,
  visited = new Set<Variable>()
): boolean {
  const unwrapped = unwrapArrayExpression(node)
  if (unwrapped.type === "ArrayExpression") return true
  if (unwrapped.type === "CallExpression") {
    const method = arrayMethodTarget(unwrapped.callee)
    return (
      method !== null &&
      ARRAY_TRANSFORM_METHODS.has(method.name) &&
      isKnownArrayExpression(sourceCode, method.object, visited)
    )
  }
  if (unwrapped.type !== "Identifier") return false
  const variable = resolveArrayBinding(sourceCode, unwrapped)
  if (variable === null || visited.has(variable)) return false
  visited.add(variable)
  if (variable.references.some((reference) => reference.isWrite() && !reference.init)) return false
  for (const identifier of variable.identifiers) {
    const annotation = identifier.typeAnnotation?.typeAnnotation
    if (annotation !== undefined) return isArrayAnnotation(annotation)
  }
  for (const definition of variable.defs) {
    if (
      definition.type === "Variable" &&
      definition.node.type === "VariableDeclarator" &&
      definition.node.id.type === "Identifier" &&
      definition.node.init !== null &&
      definition.node.parent.type === "VariableDeclaration" &&
      definition.node.parent.kind === "const"
    ) {
      return isKnownArrayExpression(sourceCode, definition.node.init, visited)
    }
  }
  return false
}

function enclosingReducer(node: ESTree.Node) {
  let parent: ESTree.Node | null = node.parent
  while (parent !== null) {
    if (parent.type === "FunctionDeclaration") return null
    if (parent.type === "ArrowFunctionExpression" || parent.type === "FunctionExpression") {
      const callback = parent
      let owner: ESTree.Node | null = callback.parent
      while (owner !== null && unwrapArrayExpression(owner) === callback) owner = owner.parent
      if (owner?.type !== "CallExpression") return null
      const method = arrayMethodTarget(owner.callee)
      const firstArgument = owner.arguments[0]
      if (
        method === null ||
        (method.name !== "reduce" && method.name !== "reduceRight") ||
        owner.arguments.length > 2 ||
        firstArgument === undefined ||
        unwrapArrayExpression(firstArgument) !== callback
      ) {
        return null
      }
      const firstParameter = callback.params[0]
      const accumulator = firstParameter?.type === "AssignmentPattern" ? firstParameter.left : firstParameter
      if (accumulator?.type !== "Identifier") return null
      return { callback, accumulator, initialValue: owner.arguments[1] }
    }
    parent = parent.parent
  }
  return null
}

function referencesAccumulator(
  sourceCode: SourceCode,
  node: ESTree.Node,
  accumulator: Variable,
  visited = new Set<Variable>()
): boolean {
  const variable = resolveArrayBinding(sourceCode, node)
  if (variable === null || visited.has(variable)) return false
  if (variable === accumulator) return true
  visited.add(variable)
  if (variable.references.some((reference) => reference.isWrite() && !reference.init)) return false
  for (const definition of variable.defs) {
    if (
      definition.type === "Variable" &&
      definition.node.type === "VariableDeclarator" &&
      definition.node.id.type === "Identifier" &&
      definition.node.init !== null &&
      definition.node.parent.type === "VariableDeclaration" &&
      definition.node.parent.kind === "const"
    ) {
      return referencesAccumulator(sourceCode, definition.node.init, accumulator, visited)
    }
  }
  return false
}

function isGlobalCopyOwner(sourceCode: SourceCode, node: ESTree.Node, name: string): boolean {
  const unwrapped = unwrapArrayExpression(node)
  if (unwrapped.type !== "Identifier" || unwrapped.name !== name) return false
  const variable = resolveArrayBinding(sourceCode, unwrapped)
  return variable === null || variable.defs.length === 0
}

/** Reject non-spread copies of reducer accumulators; pair with oxc/no-accumulating-spread. */
export default defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow copying growing reducer accumulators with Object.assign, Array.from, or array copy methods."
    },
    messages: {
      accumulatorCopy:
        "Do not copy the reducer accumulator on every iteration; growing copies can cause quadratic work. Mutate a fresh, locally owned accumulator and return it, or use an iterator pipeline/flatMap."
    }
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const method = arrayMethodTarget(node.callee)
        if (method === null) return
        const reducer = enclosingReducer(node)
        if (reducer === null) return
        const accumulator = context.sourceCode
          .getDeclaredVariables(reducer.callback)
          .find((variable) =>
            variable.identifiers.some((identifier) => identifier.start === reducer.accumulator.start)
          )
        if (accumulator === undefined) return
        const isAccumulator = (expression: ESTree.Node) =>
          referencesAccumulator(context.sourceCode, expression, accumulator)
        let copiesAccumulator = false
        if (method.name === "assign" && isGlobalCopyOwner(context.sourceCode, method.object, "Object")) {
          const target = node.arguments[0]
          copiesAccumulator =
            target !== undefined &&
            unwrapArrayExpression(target).type === "ObjectExpression" &&
            node.arguments.slice(1).some(isAccumulator)
        } else if (method.name === "from" && isGlobalCopyOwner(context.sourceCode, method.object, "Array")) {
          const source = node.arguments[0]
          copiesAccumulator = source !== undefined && isAccumulator(source)
        } else if (ARRAY_COPY_METHODS.has(method.name)) {
          const initialValue = reducer.initialValue
          const arrayAccumulator =
            initialValue !== undefined && isKnownArrayExpression(context.sourceCode, initialValue)
          copiesAccumulator = arrayAccumulator && isAccumulator(method.object)
        }
        if (copiesAccumulator) context.report({ node, messageId: "accumulatorCopy" })
      }
    }
  }
})
