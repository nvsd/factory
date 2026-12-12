import { test, expect } from "bun:test"
import { inspect } from "./architecture.js"
import { grade, reconcile, release } from "./release.js"

test("clients and contracts cannot import trusted implementations", () => {
  inspect("src/client/view.ts", 'import { edit } from "../contract/edit"')
  expect(() => inspect("src/client/view.ts", 'import("../server/data")')).toThrow()
  expect(() => inspect("contract/index.ts", 'export * from "bun:sqlite"')).toThrow()
  expect(() => inspect("apps/a/bun.lock", "")).toThrow()
  expect(() => inspect("web/index.js", "Bun.env.KEY")).toThrow()
})

test("billing includes failed attempts and rejects drift or duplicate charges", () => {
  const first = { operation: "1", event: "a", payer: "p", cost: 2, category: "build", outcome: "failed" }
  const second = { ...first, event: "b", outcome: "success" }
  const data = { attempts: [first, second], provider: [first, second], invoice: 4, revenue: 5, minimumMargin: 1 }
  expect(reconcile(data).costPerSuccess).toBe(4)
  expect(() => reconcile({ ...data, invoice: 3 })).toThrow()
  expect(() => reconcile({ ...data, provider: [first, first] })).toThrow()
  expect(() => reconcile({ ...data, attempts: [first, { ...second, payer: "q" }] })).toThrow()
  expect(() => reconcile({ ...data, revenue: 4 })).toThrow()
})

test("a self-reported success cannot override an artifact mismatch", () => {
  const task = { task: "export", digest: "a".repeat(64), baseline: true }
  const run = { ...task, model: "m", gateway: "g", source: "live", cost: 5, elapsedMs: 3 }
  const other = { ...run, gateway: "h", digest: "b".repeat(64), success: true }
  const result = grade({ tasks: [task], runs: [run, other] })
  expect(result.map(r => r.regressions)).toEqual([0, 1])
  expect(() => grade({ tasks: [task], runs: [{ ...run, source: "fixture" }] })).toThrow()
})

test("release requires current, measured, scoped evidence", () => {
  const check = { id: "product", owner: "Research", outcome: "Save", invariant: "Unaided",
    counterexample: "Needs help", reproduce: "Observe first save", evidence: "Study 1",
    source: "human", direction: "min", threshold: 4, observed: 5 }
  const scope = { ui: "CLI", shared: "Solo", privacy: "Public data", voice: "Text",
    billing: "Free", agent: "Manual", hosting: "Local" }
  const report = { commit: "v1", scope, checks: [check] }
  expect(release(report, "v1").checks).toBe(1)
  expect(() => release(report, "v2")).toThrow()
  expect(() => release({ ...report, scope: { ...scope, agent: true } }, "v1")).toThrow()
  expect(() => release({ ...report, checks: [{ ...check, observed: 3 }] }, "v1")).toThrow()
})
