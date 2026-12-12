import { Effect } from "effect"
import { openStore } from "./store.ts"

await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
  const [, , file, actor, mode] = Bun.argv
  const store = yield* openStore(file)
  if (mode === "crash") {
    const result = yield* store.rename(actor, { id: "1", revision: 0, title: "Friday" })
    if (result.kind !== "applied") throw Error("Commit failed")
    process.kill(process.pid, "SIGKILL")
    return
  }
  console.log("ready")
  yield* Effect.promise(() => Bun.stdin.text())
  console.log((yield* store.rename(actor, { id: "1", title: actor, revision: 0 })).kind)
})))
