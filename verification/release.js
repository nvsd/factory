import assert from "node:assert/strict"

function label(value) {
  assert.ok(typeof value === "string" && value.trim(), "Expected a nonempty label")
  return value
}
function amount(value) {
  assert.ok(Number.isSafeInteger(value) && value >= 0, "Expected nonnegative integer units")
  return value
}
function index(rows, key) {
  assert.ok(Array.isArray(rows) && rows.length, "Missing evidence rows")
  const map = new Map()
  for (const row of rows) {
    const id = label(row[key])
    assert.ok(!map.has(id), "Duplicate " + key)
    map.set(id, row)
  }
  return map
}

// Compare one closed billing period in one currency, in integer minor units.
export function reconcile({ attempts, provider, invoice, revenue, minimumMargin }) {
  const charges = index(provider, "event")
  const payers = new Map()
  const completed = new Set()
  const costs = { development: 0, build: 0, hosting: 0 }
  for (const [id, row] of index(attempts, "event")) {
    const operation = label(row.operation)
    const payer = label(row.payer)
    if (payers.has(operation)) assert.equal(payers.get(operation), payer, "Payer drift")
    payers.set(operation, payer)
    assert.ok(Object.hasOwn(costs, row.category))
    assert.equal(charges.get(id)?.cost, amount(row.cost), "Unmatched provider event")
    charges.delete(id)
    costs[row.category] = amount(costs[row.category] + row.cost)
    assert.ok(["success", "failed", "idle", "cancelled"].includes(row.outcome))
    if (row.outcome === "success") {
      assert.ok(!completed.has(operation), "Duplicate success")
      completed.add(operation)
    }
  }
  assert.equal(charges.size, 0, "Unrecorded provider events")
  const spend = amount(Object.values(costs).reduce((a,b) => a+b))
  assert.equal(spend, amount(invoice), "Invoice mismatch")
  const margin = amount(revenue) - spend
  assert.ok(Number.isSafeInteger(minimumMargin) && margin >= minimumMargin, "Margin below budget")
  return { costs, spend, margin, successes: completed.size,
    costPerSuccess: completed.size ? spend / completed.size : null }
}

// Grade externally observed artifacts, with expected digests fixed by the task owner.
export function grade({ tasks, runs }) {
  const expected = index(tasks, "task")
  const groups = new Map()
  for (const run of runs) {
    const key = JSON.stringify([label(run.model), label(run.gateway)])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(run)
  }
  assert.ok(groups.size, "No agent runs")
  const results = []
  for (const [key, rows] of groups) {
    const actual = index(rows, "task")
    assert.equal(actual.size, expected.size, "Unequal workloads")
    let cost = 0, elapsedMs = 0, passed = 0, regressions = 0
    for (const [task, spec] of expected) {
      const run = actual.get(task)
      assert.ok(run && run.source === "live", "Missing live run")
      assert.match(spec.digest, /^[a-f0-9]{64}$/)
      assert.equal(typeof spec.baseline, "boolean")
      cost = amount(cost + amount(run.cost))
      elapsedMs = amount(elapsedMs + amount(run.elapsedMs))
      if (run.digest === spec.digest) passed++
      else if (spec.baseline) regressions++
    }
    results.push({ key, passed, total: rows.length, regressions, elapsedMs, cost,
      costPerSuccess: passed ? cost / passed : null })
  }
  return results
}

export function release(report, commit) {
  assert.equal(report.commit, commit, "Stale release evidence")
  const checks = index(report.checks, "id")
  const scopes = ["ui", "shared", "privacy", "agent", "hosting", "billing", "voice"]
  for (const scope of scopes) {
    const setting = report.scope[scope]
    if (setting === true) assert.ok(checks.has(scope), "Missing check " + scope)
    else label(setting) // Document why the capability does not apply.
  }
  assert.ok(checks.has("product"), "Missing user observation")
  for (const [id, check] of checks) {
    for (const field of ["outcome", "owner", "invariant", "counterexample", "reproduce", "evidence"])
      label(check[field])
    const required = id === "product" ? "human" :
      ["agent", "hosting", "billing", "voice"].includes(id) ? "live" : "integration"
    assert.equal(check.source, required, "Wrong evidence class for " + id)
    assert.ok(Number.isFinite(check.threshold) && Number.isFinite(check.observed))
    assert.ok(check.direction === "min" ? check.observed >= check.threshold :
      check.direction === "max" && check.observed <= check.threshold, "Failed threshold " + id)
  }
  const summary = { checks: checks.size }
  if (report.scope.billing === true) summary.billing = reconcile(report.billing)
  if (report.scope.agent === true) {
    summary.agent = grade(report.agent)
    assert.ok(summary.agent.every(row => row.passed === row.total), "Agent task failed")
  }
  return summary
}

if (import.meta.main) {
  const commit = Bun.spawnSync(["git", "rev-parse", "HEAD"]).stdout.toString().trim()
  assert.match(commit, /^[a-f0-9]{40}$/)
  const file = Bun.argv[2] ?? "release-evidence.json"
  assert.ok(await Bun.file(file).exists(), "Missing release evidence. See VERIFICATION.md")
  console.log(release(await Bun.file(file).json(), commit))
}
