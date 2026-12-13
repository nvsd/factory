import { defineRule } from "@oxlint/plugins"

type MemberNode = {
  readonly type?: string
  readonly typeAnnotation?: {
    readonly type?: string
    readonly typeAnnotation?: { readonly type?: string }
  }
}

const isCallableMember = (member: MemberNode): boolean => {
  if (member.type === "TSMethodSignature" || member.type === "TSCallSignatureDeclaration") {
    return true
  }
  const inner = member.typeAnnotation?.typeAnnotation
  return inner?.type === "TSFunctionType"
}

const isPureDataObjectMembers = (members: ReadonlyArray<MemberNode>): boolean => {
  if (members.length === 0) return false
  return members.every((member) => !isCallableMember(member))
}

const isUiPropsName = (name: string, filename: string): boolean =>
  filename.endsWith(".tsx") && name.endsWith("Props")

const MESSAGE =
  "Do not hand-write data types (Parse, don't validate). Derive types from an Effect Schema (`typeof Foo.Type`) or Drizzle table (`typeof table.$inferSelect`) so boundaries parse untrusted input instead of casting."

export default defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow hand-written data `type` and `interface` object shapes; derive domain/wire types from Effect Schema or Drizzle tables (Parse, don't validate)."
    }
  },
  create(context) {
    const filename = context.filename ?? ""
    if (filename.endsWith(".d.ts")) return {}

    return {
      TSInterfaceDeclaration(node) {
        const name = node.id?.name ?? ""
        if (isUiPropsName(name, filename)) return
        const members = (node.body?.body ?? []) as ReadonlyArray<MemberNode>
        if (isPureDataObjectMembers(members)) {
          context.report({ node, message: MESSAGE })
        }
      },
      TSTypeAliasDeclaration(node) {
        const name = node.id?.name ?? ""
        if (isUiPropsName(name, filename)) return
        if (node.typeAnnotation?.type !== "TSTypeLiteral") return
        const members = (node.typeAnnotation.members ?? []) as ReadonlyArray<MemberNode>
        if (isPureDataObjectMembers(members)) {
          context.report({ node, message: MESSAGE })
        }
      }
    }
  }
})
