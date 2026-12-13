import { defineRule, type ESTree, type Scope, type SourceCode, type Variable } from "@oxlint/plugins"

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

type UnsafeDictionary = {
  readonly kind: "unsafe-dictionary"
  readonly unsafeValue: "any" | "empty-object" | "object" | "union" | "unknown"
}

type WideningTargetKind = "anonymous object" | "generic container" | "object" | "open dictionary" | "unknown"

type WideningTarget = {
  readonly kind: WideningTargetKind
}

type TypeEnvironment = {
  readonly interfaces: ReadonlyMap<string, readonly ESTree.TSInterfaceDeclaration[]>
  readonly typeAliases: LexicalTypeAliasEnvironment
}

type FunctionParameter = ESTree.ParamPattern
type FunctionExpression = ESTree.ArrowFunctionExpression | ESTree.Function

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

function classifyUnsafeDictionaryValue(
  valueType: ESTree.TSType,
  environment: TypeEnvironment
): UnsafeDictionary | null {
  const unsafeValue = unsafeDirectValue(valueType, environment, new Map(), new Set())
  return unsafeValue === null ? null : { kind: "unsafe-dictionary", unsafeValue }
}

function isBroadMappedKey(
  type: ESTree.TSType,
  environment: TypeEnvironment,
  substitutions: TypeAliasEnvironment,
  visitedAliases: ReadonlySet<string> = new Set()
): boolean {
  const unwrapped = unwrapTransparentType(type)
  if (
    unwrapped.type === "TSStringKeyword" ||
    unwrapped.type === "TSNumberKeyword" ||
    unwrapped.type === "TSSymbolKeyword"
  ) {
    return true
  }
  if (unwrapped.type === "TSUnionType") {
    return unwrapped.types.some((member) =>
      isBroadMappedKey(member, environment, substitutions, visitedAliases)
    )
  }
  if (unwrapped.type !== "TSTypeReference") return false
  const name = typeReferenceName(unwrapped)
  if (name === null) return false
  const substitution = substitutions.get(name)
  if (substitution !== undefined && !isUnappliedReferenceTo(substitution, name)) {
    return isBroadMappedKey(substitution, environment, substitutions, visitedAliases)
  }
  if (name === "PropertyKey" && isBuiltIn(name, unwrapped, environment)) return true
  const alias = visibleTypeAlias(name, unwrapped, environment.typeAliases)
  if (alias === null || (alias.typeParameters?.params.length ?? 0) > 0 || visitedAliases.has(name)) {
    return false
  }
  const nextVisited = new Set(visitedAliases)
  nextVisited.add(name)
  return isBroadMappedKey(alias.typeAnnotation, environment, substitutions, nextVisited)
}

function hasBroadRecordKey(
  type: ESTree.TSTypeReference,
  environment: TypeEnvironment,
  substitutions: TypeAliasEnvironment
): boolean {
  const key = type.typeArguments?.params[0]
  return key === undefined || isBroadMappedKey(key, environment, substitutions)
}

function classifyAliasBroadTarget(
  type: ESTree.TSType,
  environment: TypeEnvironment,
  substitutions: TypeAliasEnvironment,
  resolvingAliases: ReadonlySet<string>
): WideningTarget | null {
  const unwrapped = unwrapTransparentType(type)
  if (unwrapped.type === "TSUnknownKeyword") return { kind: "unknown" }
  if (unwrapped.type === "TSObjectKeyword") return { kind: "object" }
  if (unwrapped.type === "TSTypeLiteral") {
    return unwrapped.members.some((member) => member.type === "TSIndexSignature")
      ? { kind: "open dictionary" }
      : null
  }
  if (unwrapped.type === "TSMappedType") {
    return isBroadMappedKey(unwrapped.constraint, environment, substitutions)
      ? { kind: "open dictionary" }
      : null
  }
  if (unwrapped.type !== "TSTypeReference") return null
  const name = typeReferenceName(unwrapped)
  if (name === null) return null
  const substitution = substitutions.get(name)
  if (substitution !== undefined) {
    return isUnappliedReferenceTo(substitution, name)
      ? null
      : classifyAliasBroadTarget(substitution, environment, substitutions, resolvingAliases)
  }
  if (TRANSPARENT_WRAPPERS.has(name) && isBuiltIn(name, unwrapped, environment)) {
    const wrapped = unwrapped.typeArguments?.params[0]
    return wrapped === undefined
      ? null
      : classifyAliasBroadTarget(wrapped, environment, substitutions, resolvingAliases)
  }
  if (name === "Record" && isBuiltIn(name, unwrapped, environment)) {
    return hasBroadRecordKey(unwrapped, environment, substitutions) ? { kind: "open dictionary" } : null
  }
  const alias = visibleTypeAlias(name, unwrapped, environment.typeAliases)
  if (alias === null || resolvingAliases.has(name)) return null
  const nextSubstitutions = aliasSubstitution(alias, unwrapped, substitutions)
  if (nextSubstitutions === null) return null
  const nextResolving = new Set(resolvingAliases)
  nextResolving.add(name)
  return classifyAliasBroadTarget(alias.typeAnnotation, environment, nextSubstitutions, nextResolving)
}

function classifyWideningTarget(type: ESTree.TSType, environment: TypeEnvironment): WideningTarget | null {
  const unwrapped = unwrapTransparentType(type)
  if (unwrapped.type === "TSUnknownKeyword") return { kind: "unknown" }
  if (unwrapped.type === "TSObjectKeyword") return { kind: "object" }
  if (unwrapped.type === "TSTypeLiteral") {
    return unwrapped.members.some((member) => member.type === "TSIndexSignature")
      ? { kind: "open dictionary" }
      : unwrapped.members.length > 0
        ? { kind: "anonymous object" }
        : null
  }
  if (unwrapped.type === "TSMappedType") return { kind: "open dictionary" }
  if (unwrapped.type !== "TSTypeReference") return null
  const name = typeReferenceName(unwrapped)
  if (name === null) return null
  if (TRANSPARENT_WRAPPERS.has(name) && isBuiltIn(name, unwrapped, environment)) {
    const wrapped = unwrapped.typeArguments?.params[0]
    return wrapped === undefined ? null : classifyWideningTarget(wrapped, environment)
  }
  if (name === "Record" && isBuiltIn(name, unwrapped, environment)) {
    return hasBroadRecordKey(unwrapped, environment, new Map()) ? { kind: "open dictionary" } : null
  }
  const alias = visibleTypeAlias(name, unwrapped, environment.typeAliases)
  if (alias === null) return null
  if ((alias.typeParameters?.params.length ?? 0) > 0) {
    const substitutions = aliasSubstitution(alias, unwrapped, new Map())
    const resolved =
      substitutions === null
        ? null
        : classifyAliasBroadTarget(alias.typeAnnotation, environment, substitutions, new Set([name]))
    return resolved?.kind === "open dictionary" ? { kind: "generic container" } : null
  }
  const substitutions = aliasSubstitution(alias, unwrapped, new Map())
  if (substitutions === null) return null
  return classifyAliasBroadTarget(alias.typeAnnotation, environment, substitutions, new Set([name]))
}

function isKnownEvidenceExpression(expression: ESTree.Expression): boolean {
  let current = expression
  while (
    current.type === "ParenthesizedExpression" ||
    current.type === "TSAsExpression" ||
    current.type === "TSTypeAssertion" ||
    current.type === "TSNonNullExpression" ||
    current.type === "TSSatisfiesExpression"
  ) {
    current = current.expression
  }
  if (current.type === "ObjectExpression") return true
  return (
    current.type === "ArrayExpression" ||
    current.type === "ArrowFunctionExpression" ||
    current.type === "ClassExpression" ||
    current.type === "FunctionExpression" ||
    current.type === "NewExpression" ||
    current.type === "Literal" ||
    current.type === "TemplateLiteral" ||
    current.type === "UnaryExpression"
  )
}

function containsUnknownType(type: ESTree.TSType): boolean {
  if (type.type === "TSUnknownKeyword") return true
  if (type.type === "TSParenthesizedType") return containsUnknownType(type.typeAnnotation)
  return type.type === "TSUnionType" && type.types.some(containsUnknownType)
}

function functionParameterTypeAnnotation(
  parameter: FunctionParameter
): ESTree.TSTypeAnnotation | null | undefined {
  if (parameter.type === "TSParameterProperty") {
    return functionParameterTypeAnnotation(parameter.parameter)
  }
  if (parameter.type === "RestElement") {
    return parameter.typeAnnotation ?? functionParameterTypeAnnotation(parameter.argument)
  }
  if (parameter.type === "AssignmentPattern") {
    return parameter.typeAnnotation ?? functionParameterTypeAnnotation(parameter.left)
  }
  return parameter.typeAnnotation
}

function functionParameterBindingName(parameter: FunctionParameter, sourceCode: SourceCode): string {
  if (parameter.type === "TSParameterProperty") {
    return functionParameterBindingName(parameter.parameter, sourceCode)
  }
  if (parameter.type === "AssignmentPattern") {
    return functionParameterBindingName(parameter.left, sourceCode)
  }
  if (parameter.type === "RestElement") {
    return functionParameterBindingName(parameter.argument, sourceCode)
  }
  if (parameter.type === "Identifier") return parameter.name

  const sourceText = sourceCode.getText(parameter)
  const annotationStart = parameter.typeAnnotation?.start
  return annotationStart === undefined
    ? sourceText
    : sourceText.slice(0, annotationStart - parameter.start).trimEnd()
}

function resolveVariable(sourceCode: SourceCode, identifier: ESTree.IdentifierReference): Variable | null {
  let scope: Scope | null = sourceCode.getScope(identifier)
  while (scope !== null) {
    const variable = scope.set.get(identifier.name)
    if (variable !== undefined) return variable
    scope = scope.upper
  }
  return null
}

function unwrapExpression(expression: ESTree.Expression): ESTree.Expression {
  let current = expression
  while (
    current.type === "ParenthesizedExpression" ||
    current.type === "TSAsExpression" ||
    current.type === "TSSatisfiesExpression" ||
    current.type === "TSTypeAssertion" ||
    current.type === "TSNonNullExpression"
  ) {
    current = current.expression
  }
  return current
}

function variableDeclarator(variable: Variable): ESTree.VariableDeclarator | null {
  if (variable.defs.length !== 1) return null
  const [definition] = variable.defs
  return definition?.type === "Variable" && definition.node.type === "VariableDeclarator"
    ? definition.node
    : null
}

function isStableConstVariable(variable: Variable, declarator: ESTree.VariableDeclarator): boolean {
  return (
    declarator.parent.type === "VariableDeclaration" &&
    declarator.parent.kind === "const" &&
    variable.references.every((reference) => reference.init || !reference.isWrite())
  )
}

function hasKnownEvidence(
  sourceCode: SourceCode,
  expression: ESTree.Expression,
  visitedVariables = new Set<Variable>()
): boolean {
  if (isKnownEvidenceExpression(expression)) return true
  const unwrapped = unwrapExpression(expression)
  if (unwrapped.type !== "Identifier") return false
  const variable = resolveVariable(sourceCode, unwrapped)
  if (variable === null || visitedVariables.has(variable)) return false
  const declarator = variableDeclarator(variable)
  if (declarator === null || declarator.init === null || !isStableConstVariable(variable, declarator)) {
    return false
  }
  visitedVariables.add(variable)
  return hasKnownEvidence(sourceCode, declarator.init, visitedVariables)
}

function isFunctionExpression(node: ESTree.Node): node is FunctionExpression {
  return (
    node.type === "ArrowFunctionExpression" ||
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression" ||
    node.type === "TSDeclareFunction" ||
    node.type === "TSEmptyBodyFunctionExpression"
  )
}

function localFunctionForCall(sourceCode: SourceCode, callee: ESTree.Expression): FunctionExpression | null {
  const unwrapped = unwrapExpression(callee)
  if (isFunctionExpression(unwrapped)) return unwrapped
  if (unwrapped.type !== "Identifier") return null
  const variable = resolveVariable(sourceCode, unwrapped)
  if (variable === null || variable.defs.length !== 1) return null
  const [definition] = variable.defs
  if (definition === undefined) return null
  if (definition.type === "FunctionName" && isFunctionExpression(definition.node)) {
    return definition.node
  }
  if (definition.type !== "Variable" || definition.node.type !== "VariableDeclarator") {
    return null
  }
  const initializer = definition.node.init
  if (initializer === null) return null
  const unwrappedInitializer = unwrapExpression(initializer)
  return isFunctionExpression(unwrappedInitializer) ? unwrappedInitializer : null
}

function variableTypeAnnotation(sourceCode: SourceCode, variable: Variable): ESTree.TSTypeAnnotation | null {
  if (variable.defs.length !== 1) return null
  const [definition] = variable.defs
  if (definition === undefined) return null
  if (
    definition.type === "Variable" &&
    definition.node.type === "VariableDeclarator" &&
    definition.node.id.type === "Identifier"
  ) {
    return definition.node.id.typeAnnotation ?? null
  }
  if (definition.type !== "Parameter" || !isFunctionExpression(definition.node)) {
    return null
  }
  const parameter = definition.node.params.find(
    (candidate) => functionParameterBindingName(candidate, sourceCode) === variable.name
  )
  return parameter === undefined ? null : (functionParameterTypeAnnotation(parameter) ?? null)
}

function hasInformativeType(type: ESTree.TSType, environment: TypeEnvironment): boolean {
  return classifyUnsafeDictionaryValue(type, environment) === null
}

function hasKnownCallArgumentEvidence(
  sourceCode: SourceCode,
  expression: ESTree.Expression,
  environment: TypeEnvironment,
  visitedVariables = new Set<Variable>()
): boolean {
  if (expression.type === "ParenthesizedExpression" || expression.type === "TSNonNullExpression") {
    return hasKnownCallArgumentEvidence(sourceCode, expression.expression, environment, visitedVariables)
  }
  if (expression.type === "TSAsExpression" || expression.type === "TSTypeAssertion") {
    return hasInformativeType(expression.typeAnnotation, environment)
  }
  if (expression.type === "TSSatisfiesExpression") {
    return hasKnownCallArgumentEvidence(sourceCode, expression.expression, environment, visitedVariables)
  }
  if (expression.type === "CallExpression") {
    const owner = localFunctionForCall(sourceCode, expression.callee)
    const returnType = owner?.returnType?.typeAnnotation
    return returnType !== undefined && hasInformativeType(returnType, environment)
  }
  if (expression.type !== "Identifier") return isKnownEvidenceExpression(expression)
  const variable = resolveVariable(sourceCode, expression)
  if (variable === null || visitedVariables.has(variable)) return false
  const annotation = variableTypeAnnotation(sourceCode, variable)
  if (annotation !== null) {
    return hasInformativeType(annotation.typeAnnotation, environment)
  }
  const declarator = variableDeclarator(variable)
  if (declarator === null || declarator.init === null || !isStableConstVariable(variable, declarator)) {
    return false
  }
  visitedVariables.add(variable)
  return hasKnownCallArgumentEvidence(sourceCode, declarator.init, environment, visitedVariables)
}

function typePredicateSubjectIndex(sourceCode: SourceCode, owner: FunctionExpression): number | null {
  const predicate = owner.returnType?.typeAnnotation
  if (predicate?.type !== "TSTypePredicate" || predicate.parameterName.type !== "Identifier") {
    return null
  }
  const predicateParameterName = predicate.parameterName.name
  const index = owner.params.findIndex(
    (parameter) => functionParameterBindingName(parameter, sourceCode) === predicateParameterName
  )
  return index === -1 ? null : index
}

function annotationTarget(
  annotation: ESTree.TSTypeAnnotation | null | undefined,
  environment: TypeEnvironment
): WideningTarget | null {
  return annotation === null || annotation === undefined
    ? null
    : classifyWideningTarget(annotation.typeAnnotation, environment)
}

function enclosingFunction(node: ESTree.Node): FunctionExpression | null {
  let current: ESTree.Node | null = node.parent
  while (current !== null && current.type !== "Program") {
    if (
      current.type === "ArrowFunctionExpression" ||
      current.type === "FunctionDeclaration" ||
      current.type === "FunctionExpression"
    ) {
      return current
    }
    current = current.parent
  }
  return null
}

function sourceKeyName(sourceCode: SourceCode, key: ESTree.PropertyKey): string {
  if (key.type === "Identifier" || key.type === "PrivateIdentifier") return key.name
  if (key.type === "Literal") return String(key.value)
  return sourceCode.getText(key)
}

function functionName(sourceCode: SourceCode, owner: FunctionExpression | null): string {
  if (owner === null) return "anonymous function"
  if (owner.id !== null) return owner.id.name
  const parent = owner.parent
  if (parent.type === "VariableDeclarator" && parent.id.type === "Identifier") return parent.id.name
  if (parent.type === "MethodDefinition") return sourceKeyName(sourceCode, parent.key)
  return "anonymous function"
}

function isEmptyObjectExpression(expression: ESTree.Expression): boolean {
  const unwrapped = unwrapExpression(expression)
  return unwrapped.type === "ObjectExpression" && unwrapped.properties.length === 0
}

function isDictionaryAccumulatorTarget(destination: WideningTarget): boolean {
  return destination.kind === "open dictionary" || destination.kind === "generic container"
}

function hasParentAssertion(node: ESTree.Node): boolean {
  return node.parent?.type === "TSAsExpression" || node.parent?.type === "TSTypeAssertion"
}

/** Detect sound syntactic cases where a known value is explicitly widened and loses evidence. */
export default defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow syntactically established values from flowing into explicitly broad or anonymous target types that discard useful evidence."
    },
    messages: {
      widening:
        "The explicit {{target}} type on {{subject}} discards known type evidence. Keep inference, validate with `satisfies`, or use a named owner contract."
    }
  },
  createOnce(context) {
    let environment: TypeEnvironment | null = null

    const reportFlow = (
      expression: ESTree.Expression,
      destination: WideningTarget | null,
      subject: string
    ) => {
      if (destination === null) return
      if (isDictionaryAccumulatorTarget(destination) && isEmptyObjectExpression(expression)) {
        return
      }
      if (!hasKnownEvidence(context.sourceCode, expression)) return
      context.report({
        node: expression,
        messageId: "widening",
        data: { subject, target: destination.kind }
      })
    }

    const targetFromAnnotation = (annotation: ESTree.TSTypeAnnotation | null | undefined) =>
      environment === null ? null : annotationTarget(annotation, environment)

    return {
      Program(node) {
        environment = createTypeEnvironment(node, context.sourceCode.visitorKeys)
      },
      VariableDeclarator(node) {
        if (node.init === null || node.id.type !== "Identifier") return
        reportFlow(node.init, targetFromAnnotation(node.id.typeAnnotation), `binding \`${node.id.name}\``)
      },
      PropertyDefinition(node) {
        if (node.value === null) return
        reportFlow(
          node.value,
          targetFromAnnotation(node.typeAnnotation),
          `property \`${sourceKeyName(context.sourceCode, node.key)}\``
        )
      },
      AccessorProperty(node) {
        if (node.value === null) return
        reportFlow(
          node.value,
          targetFromAnnotation(node.typeAnnotation),
          `property \`${sourceKeyName(context.sourceCode, node.key)}\``
        )
      },
      AssignmentExpression(node) {
        if (node.operator !== "=" || node.left.type !== "Identifier") return
        const variable = resolveVariable(context.sourceCode, node.left)
        if (variable === null) return
        const declarator = variableDeclarator(variable)
        if (declarator === null || declarator.id.type !== "Identifier") return
        reportFlow(
          node.right,
          targetFromAnnotation(declarator.id.typeAnnotation),
          `binding \`${declarator.id.name}\``
        )
      },
      CallExpression(node) {
        if (environment === null) return
        const owner = localFunctionForCall(context.sourceCode, node.callee)
        if (owner === null) return
        const parameterIndex = typePredicateSubjectIndex(context.sourceCode, owner)
        if (parameterIndex === null) return
        const parameter = owner.params[parameterIndex]
        const argument = node.arguments[parameterIndex]
        if (parameter === undefined || argument === undefined || argument.type === "SpreadElement") {
          return
        }
        const parameterAnnotation = functionParameterTypeAnnotation(parameter)
        if (
          parameterAnnotation === null ||
          parameterAnnotation === undefined ||
          !containsUnknownType(parameterAnnotation.typeAnnotation)
        ) {
          return
        }
        if (!hasKnownCallArgumentEvidence(context.sourceCode, argument, environment)) {
          return
        }
        context.report({
          node: argument,
          messageId: "widening",
          data: {
            subject: `argument for parameter \`${functionParameterBindingName(parameter, context.sourceCode)}\` of \`${functionName(context.sourceCode, owner)}\``,
            target: "unknown"
          }
        })
      },
      ReturnStatement(node) {
        if (node.argument === null) return
        const owner = enclosingFunction(node)
        reportFlow(
          node.argument,
          targetFromAnnotation(owner?.returnType),
          `return value of \`${functionName(context.sourceCode, owner)}\``
        )
      },
      ArrowFunctionExpression(node) {
        if (node.body.type === "BlockStatement") return
        reportFlow(
          node.body,
          targetFromAnnotation(node.returnType),
          `return value of \`${functionName(context.sourceCode, node)}\``
        )
      },
      TSAsExpression(node) {
        if (environment === null || hasParentAssertion(node)) return
        reportFlow(node.expression, classifyWideningTarget(node.typeAnnotation, environment), "assertion")
      },
      TSTypeAssertion(node) {
        if (environment === null || hasParentAssertion(node)) return
        reportFlow(node.expression, classifyWideningTarget(node.typeAnnotation, environment), "assertion")
      }
    }
  }
})
