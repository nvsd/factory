import { defineRule, type ESTree } from "@oxlint/plugins"

type VisitorKeys = Readonly<Record<string, readonly string[]>>
type TypeScope = ESTree.Node

type TypeBinding = {
  readonly alias: ESTree.TSTypeAliasDeclaration | null
  readonly name: string
  readonly scope: TypeScope
}

type Substitution = {
  readonly substitutions: Substitutions
  readonly type: ESTree.TSType
}

type Substitutions = ReadonlyMap<string, Substitution>

type TypeAliasEnvironment = {
  readonly aliases: readonly ESTree.TSTypeAliasDeclaration[]
  readonly bindingsByName: ReadonlyMap<string, readonly TypeBinding[]>
  readonly visitorKeys: VisitorKeys
}

type ResolvedTypeMatcher = (type: ESTree.TSType, matches: (child: ESTree.TSType) => boolean) => boolean

const environmentsByProgram = new WeakMap<ESTree.Program, TypeAliasEnvironment>()

function isNode(value: unknown): value is ESTree.Node {
  return typeof value === "object" && value !== null && "type" in value && typeof value.type === "string"
}

function childField(node: ESTree.Node, key: string): unknown {
  return Reflect.get(node, key)
}

function collectInferTypeParameterNames(
  node: ESTree.Node,
  visitorKeys: VisitorKeys,
  names: Set<string>
): void {
  if (node.type === "TSInferType") names.add(node.typeParameter.name.name)
  for (const key of visitorKeys[node.type] ?? []) {
    const value = childField(node, key)
    if (isNode(value)) {
      collectInferTypeParameterNames(value, visitorKeys, names)
      continue
    }
    if (!Array.isArray(value)) continue
    for (const child of value) {
      if (isNode(child)) collectInferTypeParameterNames(child, visitorKeys, names)
    }
  }
}

function lexicalTypeParameterNames(node: ESTree.Node, visitorKeys: VisitorKeys): ReadonlySet<string> {
  const names = new Set<string>()
  let descendant: ESTree.Node = node
  let current: ESTree.Node | null = node
  while (current !== null && current.type !== "Program") {
    if ("typeParameters" in current) {
      for (const parameter of current.typeParameters?.params ?? []) {
        names.add(parameter.name.name)
      }
    }
    if (
      current.type === "TSMappedType" &&
      (descendant === current.nameType || descendant === current.typeAnnotation)
    ) {
      names.add(current.key.name)
    }
    if (current.type === "TSConditionalType" && descendant === current.trueType) {
      collectInferTypeParameterNames(current.extendsType, visitorKeys, names)
    }
    descendant = current
    current = current.parent
  }
  return names
}

function enclosingTypeScope(node: ESTree.Node): TypeScope {
  let current: ESTree.Node | null = node.parent
  while (current !== null) {
    if (
      current.type === "Program" ||
      current.type === "BlockStatement" ||
      current.type === "TSModuleBlock" ||
      current.type === "StaticBlock" ||
      current.type === "SwitchStatement"
    ) {
      return current
    }
    current = current.parent
  }
  return node
}

function declaredTypeBinding(node: ESTree.Node): {
  readonly alias: ESTree.TSTypeAliasDeclaration | null
  readonly name: string
} | null {
  if (node.type === "TSTypeAliasDeclaration") {
    return { alias: node, name: node.id.name }
  }
  if (
    node.type === "TSInterfaceDeclaration" ||
    node.type === "TSEnumDeclaration" ||
    node.type === "ClassDeclaration" ||
    node.type === "ClassExpression"
  ) {
    return node.id === null ? null : { alias: null, name: node.id.name }
  }
  if (
    node.type === "ImportSpecifier" ||
    node.type === "ImportDefaultSpecifier" ||
    node.type === "ImportNamespaceSpecifier"
  ) {
    return { alias: null, name: node.local.name }
  }
  return null
}

function collectTypeBindings(
  node: ESTree.Node,
  visitorKeys: VisitorKeys,
  bindingsByName: Map<string, TypeBinding[]>,
  aliases: ESTree.TSTypeAliasDeclaration[]
): void {
  const declared = declaredTypeBinding(node)
  if (declared !== null) {
    const bindings = bindingsByName.get(declared.name) ?? []
    bindings.push({ ...declared, scope: enclosingTypeScope(node) })
    bindingsByName.set(declared.name, bindings)
    if (declared.alias !== null) aliases.push(declared.alias)
  }

  for (const key of visitorKeys[node.type] ?? []) {
    const value = childField(node, key)
    if (isNode(value)) {
      collectTypeBindings(value, visitorKeys, bindingsByName, aliases)
      continue
    }
    if (!Array.isArray(value)) continue
    for (const child of value) {
      if (isNode(child)) {
        collectTypeBindings(child, visitorKeys, bindingsByName, aliases)
      }
    }
  }
}

function createTypeAliasEnvironment(program: ESTree.Program, visitorKeys: VisitorKeys): TypeAliasEnvironment {
  const cached = environmentsByProgram.get(program)
  if (cached !== undefined) return cached
  const bindingsByName = new Map<string, TypeBinding[]>()
  const aliases: ESTree.TSTypeAliasDeclaration[] = []
  collectTypeBindings(program, visitorKeys, bindingsByName, aliases)
  const environment = { aliases, bindingsByName, visitorKeys }
  environmentsByProgram.set(program, environment)
  return environment
}

function ancestorDistance(ancestor: ESTree.Node, node: ESTree.Node): number | null {
  let current: ESTree.Node | null = node
  let distance = 0
  while (current !== null) {
    if (current === ancestor) return distance
    current = current.parent
    distance += 1
  }
  return null
}

function nearestTypeBindings(
  name: string,
  use: ESTree.Node,
  environment: TypeAliasEnvironment
): readonly TypeBinding[] {
  const candidates = environment.bindingsByName.get(name) ?? []
  let nearestDistance = Number.POSITIVE_INFINITY
  let nearest: TypeBinding[] = []
  for (const candidate of candidates) {
    const distance = ancestorDistance(candidate.scope, use)
    if (distance === null || distance > nearestDistance) continue
    if (distance === nearestDistance) {
      nearest.push(candidate)
      continue
    }
    nearestDistance = distance
    nearest = [candidate]
  }
  return nearest
}

function visibleTypeAlias(
  name: string,
  use: ESTree.Node,
  environment: TypeAliasEnvironment
): ESTree.TSTypeAliasDeclaration | null {
  if (lexicalTypeParameterNames(use, environment.visitorKeys).has(name)) return null
  const bindings = nearestTypeBindings(name, use, environment)
  return bindings.length === 1 ? (bindings[0]?.alias ?? null) : null
}

function typeReferenceName(type: ESTree.TSTypeReference): string | null {
  return type.typeName.type === "Identifier" ? type.typeName.name : null
}

function aliasSubstitutions(
  alias: ESTree.TSTypeAliasDeclaration,
  reference: ESTree.TSTypeReference,
  base: Substitutions
): Substitutions | null {
  const parameters = alias.typeParameters?.params ?? []
  const arguments_ = reference.typeArguments?.params ?? []
  const next = new Map(base)
  for (const [index, parameter] of parameters.entries()) {
    const explicitArgument = arguments_[index]
    const argument = explicitArgument ?? parameter.default
    if (argument === null || argument === undefined) return null
    const argumentSubstitutions = explicitArgument === undefined ? next : base
    next.set(parameter.name.name, {
      type: argument,
      substitutions: new Map(argumentSubstitutions)
    })
  }
  return next
}

function resolvedTypeMatches(
  type: ESTree.TSType,
  environment: TypeAliasEnvironment,
  matcher: ResolvedTypeMatcher
): boolean {
  const evaluate = (
    current: ESTree.TSType,
    substitutions: Substitutions,
    resolvingAliases: ReadonlySet<ESTree.TSTypeAliasDeclaration>
  ): boolean => {
    if (current.type === "TSTypeReference") {
      const name = typeReferenceName(current)
      if (name !== null) {
        const substitution = substitutions.get(name)
        if (substitution !== undefined && !current.typeArguments?.params.length) {
          return evaluate(substitution.type, substitution.substitutions, resolvingAliases)
        }
        const alias = visibleTypeAlias(name, current, environment)
        if (alias !== null && !resolvingAliases.has(alias)) {
          const nextSubstitutions = aliasSubstitutions(alias, current, substitutions)
          if (nextSubstitutions !== null) {
            const nextResolving = new Set(resolvingAliases)
            nextResolving.add(alias)
            return evaluate(alias.typeAnnotation, nextSubstitutions, nextResolving)
          }
        }
      }
    }
    return matcher(current, (child) => evaluate(child, substitutions, resolvingAliases))
  }

  return evaluate(type, new Map(), new Set())
}

/** Ban named aliases that merely conceal TypeScript's unknown top type. */
export default defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow type aliases whose resolved type is unknown; unknown must remain visible at an allowed boundary."
    },
    messages: {
      unknownAlias:
        "Type alias `{{alias}}` hides `unknown`. Keep `unknown` explicit at the parsing boundary or on an allowed `cause` field; otherwise use the parsed owner type."
    }
  },
  createOnce(context) {
    let environment: TypeAliasEnvironment | null = null

    const resolvesToUnknown = (type: ESTree.TSType): boolean =>
      environment !== null &&
      resolvedTypeMatches(type, environment, (resolved, matches) => {
        if (resolved.type === "TSUnknownKeyword") return true
        if (resolved.type === "TSParenthesizedType") {
          return matches(resolved.typeAnnotation)
        }
        return resolved.type === "TSUnionType" && resolved.types.some(matches)
      })

    return {
      Program(node) {
        environment = createTypeAliasEnvironment(node, context.sourceCode.visitorKeys)
      },
      TSTypeAliasDeclaration(node) {
        if (!resolvesToUnknown(node.typeAnnotation)) return
        context.report({
          node: node.id,
          messageId: "unknownAlias",
          data: { alias: node.id.name }
        })
      }
    }
  }
})
