import { defineRule, type ESTree } from "@oxlint/plugins"

type VisitorKeys = Readonly<Record<string, readonly string[]>>
type TypeScope = ESTree.Node

type TypeBinding = {
  readonly alias: ESTree.TSTypeAliasDeclaration | null
  readonly name: string
  readonly scope: TypeScope
}

type LexicalTypeAliasEnvironment = {
  readonly aliases: readonly ESTree.TSTypeAliasDeclaration[]
  readonly bindingsByName: ReadonlyMap<string, readonly TypeBinding[]>
  readonly visitorKeys: VisitorKeys
}

type TypeAliasEnvironment = ReadonlyMap<string, ESTree.TSType>

type ResolvedType = {
  readonly type: ESTree.TSType
  readonly substitutions: TypeAliasEnvironment
}

type UnsafeDictionary = {
  readonly kind: "unsafe-dictionary"
  readonly unsafeValue: "any" | "empty-object" | "object" | "union" | "unknown"
}

type TypeEnvironment = {
  readonly interfaces: ReadonlyMap<string, readonly ESTree.TSInterfaceDeclaration[]>
  readonly typeAliases: LexicalTypeAliasEnvironment
}

const BUILT_INS = new Set([
  "Record",
  "Readonly",
  "Partial",
  "Required",
  "Pick",
  "Omit",
  "PropertyKey",
  "NonNullable"
])
const TRANSPARENT_WRAPPERS = new Set(["Readonly", "Partial", "Required", "NonNullable"])
const environmentsByProgram = new WeakMap<ESTree.Program, LexicalTypeAliasEnvironment>()

const typeNodeKinds: ReadonlySet<string> = new Set([
  "JSDocNonNullableType",
  "JSDocNullableType",
  "JSDocUnknownType",
  "TSAnyKeyword",
  "TSArrayType",
  "TSBigIntKeyword",
  "TSBooleanKeyword",
  "TSConditionalType",
  "TSConstructorType",
  "TSFunctionType",
  "TSImportType",
  "TSIndexedAccessType",
  "TSInferType",
  "TSIntersectionType",
  "TSIntrinsicKeyword",
  "TSLiteralType",
  "TSMappedType",
  "TSNamedTupleMember",
  "TSNeverKeyword",
  "TSNullKeyword",
  "TSNumberKeyword",
  "TSObjectKeyword",
  "TSParenthesizedType",
  "TSStringKeyword",
  "TSSymbolKeyword",
  "TSTemplateLiteralType",
  "TSThisType",
  "TSTupleType",
  "TSTypeLiteral",
  "TSTypeOperator",
  "TSTypePredicate",
  "TSTypeQuery",
  "TSTypeReference",
  "TSUndefinedKeyword",
  "TSUnionType",
  "TSUnknownKeyword",
  "TSVoidKeyword"
])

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

function createTypeAliasEnvironment(
  program: ESTree.Program,
  visitorKeys: VisitorKeys
): LexicalTypeAliasEnvironment {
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
  environment: LexicalTypeAliasEnvironment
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
  environment: LexicalTypeAliasEnvironment
): ESTree.TSTypeAliasDeclaration | null {
  if (lexicalTypeParameterNames(use, environment.visitorKeys).has(name)) return null
  const bindings = nearestTypeBindings(name, use, environment)
  return bindings.length === 1 ? (bindings[0]?.alias ?? null) : null
}

function hasVisibleTypeBinding(
  name: string,
  use: ESTree.Node,
  environment: LexicalTypeAliasEnvironment
): boolean {
  return (
    lexicalTypeParameterNames(use, environment.visitorKeys).has(name) ||
    nearestTypeBindings(name, use, environment).length > 0
  )
}

function declaredStatement(statement: ESTree.Statement): ESTree.Node | null {
  return statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
    ? (statement.declaration ?? null)
    : statement
}

function createTypeEnvironment(program: ESTree.Program, visitorKeys: VisitorKeys): TypeEnvironment {
  const interfaces = new Map<string, ESTree.TSInterfaceDeclaration[]>()

  for (const statement of program.body) {
    const declaration = declaredStatement(statement)
    if (declaration?.type !== "TSInterfaceDeclaration") continue
    const declarations = interfaces.get(declaration.id.name) ?? []
    declarations.push(declaration)
    interfaces.set(declaration.id.name, declarations)
  }

  return {
    interfaces,
    typeAliases: createTypeAliasEnvironment(program, visitorKeys)
  }
}

function typeReferenceName(type: ESTree.TSTypeReference): string | null {
  return type.typeName.type === "Identifier" ? type.typeName.name : null
}

function isBuiltIn(name: string, use: ESTree.Node, environment: TypeEnvironment): boolean {
  return BUILT_INS.has(name) && !hasVisibleTypeBinding(name, use, environment.typeAliases)
}

function unwrapTransparentType(type: ESTree.TSType): ESTree.TSType {
  let current = type
  while (
    current.type === "TSParenthesizedType" ||
    (current.type === "TSTypeOperator" && current.operator === "readonly")
  ) {
    current = current.typeAnnotation
  }
  return current
}

function isUnappliedReferenceTo(type: ESTree.TSType, name: string): boolean {
  const unwrapped = unwrapTransparentType(type)
  return (
    unwrapped.type === "TSTypeReference" &&
    typeReferenceName(unwrapped) === name &&
    (unwrapped.typeArguments === null ||
      unwrapped.typeArguments === undefined ||
      unwrapped.typeArguments.params.length === 0)
  )
}

function isNeverType(type: ESTree.TSType): boolean {
  return unwrapTransparentType(type).type === "TSNeverKeyword"
}

function isEffectivelyEmptyMember(member: ESTree.TSSignature): boolean {
  return (
    member.type === "TSPropertySignature" &&
    member.optional &&
    member.typeAnnotation !== null &&
    member.typeAnnotation !== undefined &&
    isNeverType(member.typeAnnotation.typeAnnotation)
  )
}

function isEffectivelyEmptyTypeLiteral(type: ESTree.TSTypeLiteral): boolean {
  return type.members.length === 0 || type.members.every(isEffectivelyEmptyMember)
}

function isEffectivelyEmptyInterface(declarations: readonly ESTree.TSInterfaceDeclaration[]): boolean {
  if (declarations.length !== 1) return false
  const [type] = declarations
  return (
    type !== undefined &&
    type.extends.length === 0 &&
    (type.body.body.length === 0 || type.body.body.every(isEffectivelyEmptyMember))
  )
}

function resolvedSubstitutionArgument(
  type: ESTree.TSType,
  base: TypeAliasEnvironment,
  resolving: ReadonlySet<string> = new Set()
): ESTree.TSType {
  const unwrapped = unwrapTransparentType(type)
  if (unwrapped.type !== "TSTypeReference") return type
  const name = typeReferenceName(unwrapped)
  if (name === null || resolving.has(name)) return type
  const substitution = base.get(name)
  if (substitution === undefined) return type
  const nextResolving = new Set(resolving)
  nextResolving.add(name)
  return resolvedSubstitutionArgument(substitution, base, nextResolving)
}

function aliasSubstitution(
  alias: ESTree.TSTypeAliasDeclaration,
  type: ESTree.TSTypeReference,
  base: TypeAliasEnvironment
): TypeAliasEnvironment | null {
  const parameters = alias.typeParameters?.params ?? []
  const arguments_ = type.typeArguments?.params ?? []
  const next = new Map(base)
  for (const [index, parameter] of parameters.entries()) {
    const argument = arguments_[index] ?? parameter.default
    if (argument === null || argument === undefined) return null
    next.set(parameter.name.name, resolvedSubstitutionArgument(argument, next))
  }
  return next
}

function unsafeDirectValue(
  type: ESTree.TSType,
  environment: TypeEnvironment,
  substitutions: TypeAliasEnvironment,
  resolvingAliases: ReadonlySet<string>
): UnsafeDictionary["unsafeValue"] | null {
  const unwrapped = unwrapTransparentType(type)
  if (unwrapped.type === "TSUnknownKeyword") return "unknown"
  if (unwrapped.type === "TSAnyKeyword") return "any"
  if (unwrapped.type === "TSObjectKeyword") return "object"
  if (unwrapped.type === "TSTypeLiteral" && isEffectivelyEmptyTypeLiteral(unwrapped)) {
    return "empty-object"
  }
  if (unwrapped.type === "TSUnionType") {
    return unwrapped.types.some(
      (member) => unsafeDirectValue(member, environment, substitutions, resolvingAliases) !== null
    )
      ? "union"
      : null
  }
  if (unwrapped.type === "TSIntersectionType") {
    const unsafeMembers = unwrapped.types.map((member) =>
      unsafeDirectValue(member, environment, substitutions, resolvingAliases)
    )
    if (unsafeMembers.includes("any")) return "any"
    return unsafeMembers.length > 0 && unsafeMembers.every((member) => member !== null)
      ? (unsafeMembers[0] ?? null)
      : null
  }
  if (unwrapped.type !== "TSTypeReference") return null
  const name = typeReferenceName(unwrapped)
  if (name === null) return null
  if (TRANSPARENT_WRAPPERS.has(name) && isBuiltIn(name, unwrapped, environment)) {
    const wrapped = unwrapped.typeArguments?.params[0]
    return wrapped === undefined
      ? null
      : unsafeDirectValue(wrapped, environment, substitutions, resolvingAliases)
  }
  const substitution = substitutions.get(name)
  if (substitution !== undefined) {
    return isUnappliedReferenceTo(substitution, name)
      ? null
      : unsafeDirectValue(substitution, environment, substitutions, resolvingAliases)
  }
  const interfaceDeclarations = environment.interfaces.get(name)
  if (interfaceDeclarations !== undefined) {
    return isEffectivelyEmptyInterface(interfaceDeclarations) ? "empty-object" : null
  }
  const alias = visibleTypeAlias(name, unwrapped, environment.typeAliases)
  if (alias === null || resolvingAliases.has(name)) return null
  const nextSubstitutions = aliasSubstitution(alias, unwrapped, substitutions)
  if (nextSubstitutions === null) return null
  const nextResolving = new Set(resolvingAliases)
  nextResolving.add(name)
  return unsafeDirectValue(alias.typeAnnotation, environment, nextSubstitutions, nextResolving)
}

function dictionaryValueTypes(
  type: ESTree.TSType,
  environment: TypeEnvironment,
  substitutions: TypeAliasEnvironment,
  resolvingAliases: ReadonlySet<string>
): readonly ResolvedType[] {
  const unwrapped = unwrapTransparentType(type)

  if (unwrapped.type === "TSTypeLiteral") {
    return unwrapped.members.flatMap((member): readonly ResolvedType[] =>
      member.type === "TSIndexSignature" && member.typeAnnotation !== null
        ? [{ type: member.typeAnnotation.typeAnnotation, substitutions }]
        : []
    )
  }

  if (unwrapped.type === "TSMappedType") {
    return unwrapped.typeAnnotation === null ? [] : [{ type: unwrapped.typeAnnotation, substitutions }]
  }

  if (unwrapped.type !== "TSTypeReference") return []
  const name = typeReferenceName(unwrapped)
  if (name === null) return []

  const substitution = substitutions.get(name)
  if (substitution !== undefined) {
    return isUnappliedReferenceTo(substitution, name)
      ? []
      : dictionaryValueTypes(substitution, environment, substitutions, resolvingAliases)
  }

  if (TRANSPARENT_WRAPPERS.has(name) && isBuiltIn(name, unwrapped, environment)) {
    const wrapped = unwrapped.typeArguments?.params[0]
    return wrapped === undefined
      ? []
      : dictionaryValueTypes(wrapped, environment, substitutions, resolvingAliases)
  }

  if (name === "Record" && isBuiltIn(name, unwrapped, environment)) {
    const value = unwrapped.typeArguments?.params[1] ?? null
    return value === null ? [] : [{ type: value, substitutions }]
  }

  if ((name === "Pick" || name === "Omit") && isBuiltIn(name, unwrapped, environment)) {
    const source = unwrapped.typeArguments?.params[0]
    return source === undefined
      ? []
      : dictionaryValueTypes(source, environment, substitutions, resolvingAliases)
  }

  const alias = visibleTypeAlias(name, unwrapped, environment.typeAliases)
  if (alias === null || resolvingAliases.has(name)) return []
  const nextSubstitutions = aliasSubstitution(alias, unwrapped, substitutions)
  if (nextSubstitutions === null) return []
  const nextResolving = new Set(resolvingAliases)
  nextResolving.add(name)
  return dictionaryValueTypes(alias.typeAnnotation, environment, nextSubstitutions, nextResolving)
}

function classifyUnsafeDictionaryValue(
  valueType: ESTree.TSType,
  environment: TypeEnvironment
): UnsafeDictionary | null {
  const unsafeValue = unsafeDirectValue(valueType, environment, new Map(), new Set())
  return unsafeValue === null ? null : { kind: "unsafe-dictionary", unsafeValue }
}

function classifyUnsafeDictionary(
  type: ESTree.TSType,
  environment: TypeEnvironment
): UnsafeDictionary | null {
  for (const valueType of dictionaryValueTypes(type, environment, new Map(), new Set())) {
    const unsafeValue = unsafeDirectValue(valueType.type, environment, valueType.substitutions, new Set())
    if (unsafeValue !== null) return { kind: "unsafe-dictionary", unsafeValue }
  }
  return null
}

function isTypeNode(node: ESTree.Node): node is ESTree.TSType {
  return typeNodeKinds.has(node.type)
}

function isInsideTypeAliasDeclaration(node: ESTree.Node): boolean {
  let current: ESTree.Node | null = node.parent
  while (current !== null && current.type !== "Program") {
    if (current.type === "TSTypeAliasDeclaration") return true
    current = current.parent
  }
  return false
}

function isPlainAliasConsumerUse(node: ESTree.TSType, environment: TypeEnvironment): boolean {
  if (node.type !== "TSTypeReference" || node.typeArguments?.params.length) return false
  const name = typeReferenceName(node)
  return (
    name !== null &&
    visibleTypeAlias(name, node, environment.typeAliases) !== null &&
    !isInsideTypeAliasDeclaration(node)
  )
}

function isInsideTypeParameterConstraint(node: ESTree.TSType): boolean {
  let child: ESTree.Node = node
  let parent: ESTree.Node | null = child.parent
  while (parent !== null && parent.type !== "Program") {
    if (parent.type === "TSTypeParameter" && parent.constraint === child) return true
    child = parent
    parent = child.parent
  }
  return false
}

function shouldReportType(node: ESTree.TSType, environment: TypeEnvironment): boolean {
  if (isInsideTypeParameterConstraint(node)) return false
  if (isPlainAliasConsumerUse(node, environment)) return false
  if (classifyUnsafeDictionary(node, environment) === null) return false
  let current: ESTree.Node | null = node.parent
  while (current !== null && current.type !== "Program") {
    if (isTypeNode(current) && classifyUnsafeDictionary(current, environment) !== null) return false
    current = current.parent
  }
  return true
}

/** Disallow object-dictionary contracts whose direct value type is an unsafe escape hatch. */
export default defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow object-dictionary contracts whose direct value type is unknown, any, object, {}, or a union/alias containing one of those escape hatches."
    },
    messages: {
      unsafeDictionary:
        "This dictionary's {{value}} value type gives callers no concrete value contract. Use an owner/schema-derived value type; parse external payloads before insertion."
    }
  },
  createOnce(context) {
    let environment: TypeEnvironment | null = null
    const report = (node: ESTree.Node, value: string) => {
      context.report({ node, messageId: "unsafeDictionary", data: { value } })
    }
    const reportIfUnsafe = (node: ESTree.TSType) => {
      if (environment === null || !shouldReportType(node, environment)) return
      const unsafe = classifyUnsafeDictionary(node, environment)
      if (unsafe === null) return
      report(node, unsafe.unsafeValue)
    }

    return {
      Program(node) {
        environment = createTypeEnvironment(node, context.sourceCode.visitorKeys)
      },
      TSTypeReference: reportIfUnsafe,
      TSTypeLiteral: reportIfUnsafe,
      TSMappedType: reportIfUnsafe,
      TSIndexSignature(node) {
        if (environment === null || node.typeAnnotation === null || node.parent.type === "TSTypeLiteral") {
          return
        }
        const unsafe = classifyUnsafeDictionaryValue(node.typeAnnotation.typeAnnotation, environment)
        if (unsafe !== null) report(node, unsafe.unsafeValue)
      }
    }
  }
})
