import { Console, Effect, Schema } from "effect"
import catalog from "../profiles.json"
import { Profiles } from "./plan.ts"

await Effect.runPromise(
  Effect.gen(function* () {
    const profiles = yield* Schema.decodeEffect(Profiles)(catalog)
    const keys = Object.keys(profiles)
    if (!keys.length) return yield* Effect.fail("No library profiles found")
    yield* Console.log("Checked", keys.length, "profiles")
  })
)
