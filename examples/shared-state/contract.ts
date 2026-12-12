import { Schema } from "effect"

export const Title = Schema.Struct({
  title: Schema.String,
  revision: Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0))
})
export const Edit = Schema.Struct({ ...Title.fields, id: Schema.NonEmptyString })
export const Reply = Schema.Union([
  Schema.Struct({ kind: Schema.Literals(["applied", "conflict"]), current: Title }),
  Schema.Struct({ kind: Schema.Literal("replayed"), committed: Schema.Number, current: Title }),
  Schema.Struct({ kind: Schema.Literals(["invalid", "reused"]) })
])
