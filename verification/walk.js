import { chromium } from "playwright"
import assert from "node:assert/strict"
import { createStore } from "../example/store.js"

// Route all traffic in memory. Only the harness can assign an actor.
const browser = await chromium.launch()
const store = createStore()
const stalled = Promise.withResolvers()
const trace = []
const errors = []
async function client(actor, width) {
  const page = await browser.newPage({ viewport: { width, height: 720 }, reducedMotion: "reduce" })
  page.setDefaultTimeout(5000)
  page.on("pageerror", error => errors.push(error.message))
  await page.route("**/*", async route => {
    const req = route.request()
    if (req.url() === "https://factory.test/")
      return route.fulfill({ contentType: "text/html", body: await Bun.file("example/client.html").text() })
    if (req.url() !== "https://factory.test/title") return route.abort()
    if (req.method() === "GET") return route.fulfill({ json: store.read() })
    const input = JSON.parse(req.postData())
    const start = performance.now()
    const result = store.rename(actor, input)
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
  assert.deepEqual(await draft.evaluate(el => [el.value, el === document.activeElement,
    el.selectionStart, el.selectionEnd]), ["Friday", true, 0, 6])
  await a.getByText("Retry").press("Enter")
  await a.getByText("Saved", { exact: true }).waitFor()
  await a.getByText("Saturday", { exact: true }).waitFor()
  assert.deepEqual(trace.map(t => t.result), ["applied", "applied", "replayed"])
  assert.equal(trace[0].operation, trace[2].operation)
  assert.deepEqual(store.read(), { title: "Saturday", revision: 2 })
  assert.deepEqual(errors, [])
} finally {
  stalled.resolve()
  console.log(JSON.stringify(trace))
  await browser.close()
  store.close()
}
