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
  const committed = Promise.withResolvers<void>()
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
        committed.resolve()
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
      await committed.promise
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
      await a.getByRole("status").filter({ hasText: /newer title/i }).waitFor()
      for (const page of [a, b]) {
        const saved = page.locator("strong")
        await saved.waitFor()
        assert.equal(await saved.textContent(), "Saturday")
      }
      assert.deepEqual(trace.map(t => t.result), ["applied", "applied", "replayed"])
      assert.equal(trace[0].operation, trace[2].operation)
      assert.deepEqual(await Effect.runPromise(store.read), { title: "Saturday", revision: 2 })

      await draft.fill("   ")
      await draft.press("Enter")
      await a.getByRole("status").filter({ hasText: /1.*100/ }).waitFor()
      assert.equal(await draft.inputValue(), "   ")

      // Simulate an ID collision at the transport boundary. The store decides the outcome.
      await a.route("**/title", route => {
        const edit = Schema.decodeUnknownSync(Edit)(route.request().postDataJSON())
        return route.fallback({ postData: JSON.stringify({ ...edit, id: trace[0].operation }) })
      }, { times: 1 })
      await draft.fill("Sunday")
      await draft.press("Enter")
      await a.getByRole("status").filter({ hasText: /already used/i }).waitFor()
      assert.equal(await draft.inputValue(), "Sunday")
      assert.deepEqual(await Effect.runPromise(store.read), { title: "Saturday", revision: 2 })

      await a.getByRole("button", { name: "Save", exact: true }).click()
      await a.getByRole("status").filter({ hasText: /^Saved$/ }).waitFor()
      const otherDraft = b.getByLabel("Title", { exact: true })
      await otherDraft.fill("Monday")
      await otherDraft.press("Enter")
      await b.getByRole("status").filter({ hasText: /changed/i }).waitFor()
      assert.equal(await otherDraft.inputValue(), "Monday")
      assert.equal(await b.locator("strong").textContent(), "Sunday")
      assert.deepEqual(await Effect.runPromise(store.read), { title: "Sunday", revision: 3 })
      await b.getByRole("button", { name: "Save", exact: true }).click()
      await b.getByRole("status").filter({ hasText: /^Saved$/ }).waitFor()
      assert.notEqual(trace.at(-2)?.operation, trace.at(-1)?.operation)
      assert.deepEqual(await Effect.runPromise(store.read), { title: "Monday", revision: 4 })
      assert.deepEqual(errors, [])
    } finally {
      stalled.resolve()
      console.log(JSON.stringify(trace))
    }
  })
})

await Effect.runPromise(Effect.scoped(walk))
