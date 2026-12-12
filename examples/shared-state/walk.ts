import { Effect, Schema } from "effect"
import { chromium } from "playwright"
import assert from "node:assert/strict"
import { Edit } from "./contract.ts"
import { openStore } from "./store.ts"

const walk = Effect.gen(function* () {
  const bundle = yield* Effect.tryPromise(() => Bun.build({ entrypoints: ["./client.ts"], target: "browser" }))
  if (!bundle.success) throw new AggregateError(bundle.logs)
  const script = yield* Effect.promise(() => bundle.outputs[0].text())
  const browser = yield* Effect.acquireRelease(
    Effect.tryPromise(() => chromium.launch()),
    browser => Effect.promise(() => browser.close())
  )
  const store = yield* openStore()
  const stalled = Promise.withResolvers<void>()
  const trace: { actor: string; operation: string; result: string; lostAck: boolean; elapsedMs: number }[] = []
  const errors: string[] = []

  // Route all traffic in memory. Only the harness can assign an actor.
  async function client(actor: string, width: number) {
    const page = await browser.newPage({ viewport: { width, height: 720 }, reducedMotion: "reduce" })
    page.setDefaultTimeout(5000)
    page.on("pageerror", error => errors.push(error.message))
    await page.route("**/*", async route => {
      const req = route.request()
      if (req.url() === "https://factory.test/")
        return route.fulfill({ contentType: "text/html", body: await Bun.file("client.html").text() })
      if (req.url() === "https://factory.test/client.ts")
        return route.fulfill({ contentType: "text/javascript", body: script })
      if (req.url() !== "https://factory.test/title") return route.abort()
      if (req.method() === "GET") return route.fulfill({ json: await Effect.runPromise(store.read) })
      const input = Schema.decodeUnknownSync(Edit)(req.postDataJSON())
      const start = performance.now()
      const result = await Effect.runPromise(store.rename(actor, input))
      const drop = !trace.length
      trace.push({ actor, operation: input.id, result: result.kind, lostAck: drop,
        elapsedMs: performance.now() - start })
      if (drop) {
        await stalled.promise
        return route.abort()
      }
      return route.fulfill({ json: result })
    })
    await page.goto("https://factory.test/")
    await page.getByText("Untitled", { exact: true }).waitFor()
    return page
  }

  yield* Effect.tryPromise(async () => {
    try {
      const [a, b] = await Promise.all([client("a", 360), client("b", 1280)])
      const draft = a.getByLabel("Title", { exact: true })
      await draft.fill("Friday")
      await draft.press("Enter")
      await a.getByText("Pending Friday").waitFor()
      await a.getByText("Leave editor").press("Enter")
      await b.getByText("Refresh").press("Enter")
      await b.getByText("Friday", { exact: true }).waitFor()
      await b.getByLabel("Title", { exact: true }).fill("Saturday")
      await b.getByText("Save", { exact: true }).press("Enter")
      await b.getByText("Saved", { exact: true }).waitFor()
      await a.getByText("Return to editor").press("Enter")
      await draft.press("ControlOrMeta+a")
      stalled.resolve()
      await a.getByText("Unconfirmed").waitFor()
      assert.deepEqual(await draft.evaluate((el: HTMLInputElement) => [el.value, el === document.activeElement,
        el.selectionStart, el.selectionEnd]), ["Friday", true, 0, 6])
      await a.getByText("Retry").press("Enter")
      await a.getByText("Saved", { exact: true }).waitFor()
      await a.getByText("Saturday", { exact: true }).waitFor()
      assert.deepEqual(trace.map(t => t.result), ["applied", "applied", "replayed"])
      assert.equal(trace[0].operation, trace[2].operation)
      assert.deepEqual(await Effect.runPromise(store.read), { title: "Saturday", revision: 2 })
      assert.deepEqual(errors, [])
    } finally {
      stalled.resolve()
      console.log(JSON.stringify(trace))
    }
  })
})

await Effect.runPromise(Effect.scoped(walk))
