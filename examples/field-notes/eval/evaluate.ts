import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { Effect, Schema } from "effect"
import { runMutationProbes } from "./mutations.ts"
import {
  type BundleMetrics,
  type CheckResult,
  decodeBaseline,
  decodeScorecard,
  encodeBaseline,
  encodeScorecard,
  type EvaluationBaseline,
  type EvaluationScorecard,
  LatencyMetrics
} from "./scorecard.schema.ts"

const EXAMPLE_ROOT = resolve(import.meta.dir, "..")
const REPO_ROOT = resolve(EXAMPLE_ROOT, "../..")
const BASELINE_PATH = resolve(import.meta.dir, "baseline.json")

const DEFAULT_MAX_BUNDLE_GROWTH_RATIO = 1.15
const DEFAULT_MAX_OPTIMISTIC_P95_MS = 5
const decodeLatency = Schema.decodeUnknownSync(LatencyMetrics)

interface PackageJsonShape {
  readonly workspaces?: { readonly catalog?: Record<string, string> }
  readonly overrides?: Record<string, string>
}

function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;]*m/gu, "")
}

function runShellStep(name: string, cmd: ReadonlyArray<string>): CheckResult {
  const started = performance.now()
  const proc = Bun.spawnSync({
    cmd: [...cmd],
    cwd: EXAMPLE_ROOT,
    stdout: "pipe",
    stderr: "pipe"
  })
  const durationMs = Math.round(performance.now() - started)
  const output = stripAnsi(`${proc.stdout.toString()}\n${proc.stderr.toString()}`).trim()
  const interesting = output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /(?:FAIL|Error:|timed out|AssertionError|×)/u.test(line))
    .slice(0, 3)
    .join(" | ")
  const fallback = output.split("\n").filter(Boolean).slice(-3).join(" | ")
  return {
    name,
    passed: proc.exitCode === 0,
    durationMs,
    summary: proc.exitCode === 0 ? "ok" : (interesting || fallback || `exited ${proc.exitCode}`).slice(0, 320)
  }
}

function checkCatalogDrift(): ReadonlyArray<string> {
  // SAFETY: Root package.json is a checked-in workspace manifest matching PackageJsonShape.
  const rootPkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")) as PackageJsonShape
  // SAFETY: Example package.json is a checked-in workspace manifest matching PackageJsonShape.
  const examplePkg = JSON.parse(readFileSync(join(EXAMPLE_ROOT, "package.json"), "utf8")) as PackageJsonShape
  const rootCatalog = rootPkg.workspaces?.catalog ?? {}
  const exampleCatalog = examplePkg.workspaces?.catalog ?? {}

  const drifts: Array<string> = []
  const allPackages = new Set([...Object.keys(rootCatalog), ...Object.keys(exampleCatalog)])
  for (const pkg of [...allPackages].sort()) {
    const rootVersion = rootCatalog[pkg]
    const exampleVersion = exampleCatalog[pkg]
    if (!rootVersion) {
      drifts.push(`${pkg}: present in golden example (${exampleVersion}) but missing from root catalog`)
    } else if (!exampleVersion) {
      drifts.push(`${pkg}: present in root catalog (${rootVersion}) but missing from golden example catalog`)
    } else if (rootVersion !== exampleVersion) {
      drifts.push(`${pkg}: golden example has ${exampleVersion}, root catalog has ${rootVersion}`)
    }
  }
  const allOverrides = new Set([
    ...Object.keys(rootPkg.overrides ?? {}),
    ...Object.keys(examplePkg.overrides ?? {})
  ])
  for (const pkg of [...allOverrides].sort()) {
    const rootOverride = rootPkg.overrides?.[pkg]
    const exampleOverride = examplePkg.overrides?.[pkg]
    if (rootOverride !== exampleOverride) {
      drifts.push(
        `override ${pkg}: golden example has ${exampleOverride ?? "missing"}, root has ${rootOverride ?? "missing"}`
      )
    }
  }
  return drifts
}

function checkDuplicatePackages(): ReadonlyArray<string> {
  const lockPath = join(EXAMPLE_ROOT, "bun.lock")
  if (!existsSync(lockPath)) return ["bun.lock missing"]
  const lockText = readFileSync(lockPath, "utf8")
  const watched = ["effect", "drizzle-orm"] as const
  const duplicates: Array<string> = []

  for (const pkg of watched) {
    const versions = new Set<string>()
    const pattern = new RegExp(`"${pkg}@([^"]+)"`, "gu")
    for (const match of lockText.matchAll(pattern)) {
      const version = match[1]
      if (version) versions.add(version)
    }
    if (versions.size > 1) {
      duplicates.push(`${pkg}: ${[...versions].join(", ")}`)
    }
  }
  return duplicates
}

function measureBundleMetrics(): BundleMetrics {
  const assetsDir = join(EXAMPLE_ROOT, "apps/web/dist/assets")
  let webJsGzipBytes = 0
  let webCssGzipBytes = 0

  if (existsSync(assetsDir)) {
    for (const file of readdirSync(assetsDir)) {
      const fullPath = join(assetsDir, file)
      if (file.endsWith(".js")) {
        webJsGzipBytes += Bun.gzipSync(readFileSync(fullPath)).byteLength
      } else if (file.endsWith(".css")) {
        webCssGzipBytes += Bun.gzipSync(readFileSync(fullPath)).byteLength
      }
    }
  }

  const desktopMainPath = join(EXAMPLE_ROOT, "apps/desktop/out/main/index.js")
  const desktopMainBytes = existsSync(desktopMainPath) ? statSync(desktopMainPath).size : 0

  return {
    webJsGzipBytes,
    webCssGzipBytes,
    webTotalGzipBytes: webJsGzipBytes + webCssGzipBytes,
    desktopMainBytes
  }
}

function measureOptimisticLatency(): LatencyMetrics {
  const proc = Bun.spawnSync({
    cmd: ["bun", "run", "--cwd", "apps/web", "src/db/benchmark.ts"],
    cwd: EXAMPLE_ROOT,
    stdout: "pipe",
    stderr: "pipe"
  })
  if (proc.exitCode !== 0) {
    throw new Error(`Optimistic latency benchmark failed: ${proc.stderr.toString().trim()}`)
  }
  return decodeLatency(JSON.parse(proc.stdout.toString().trim()))
}

function evaluateAgainstBaseline(
  scorecard: EvaluationScorecard,
  baseline: EvaluationBaseline | undefined,
  skipMutations: boolean
): Array<string> {
  const failures: Array<string> = []

  for (const check of scorecard.checks) {
    if (!check.passed) failures.push(`Check failed: ${check.name} (${check.summary})`)
  }
  for (const drift of scorecard.catalogDrift) {
    failures.push(`Catalog drift: ${drift}`)
  }
  for (const dup of scorecard.duplicatePackages) {
    failures.push(`Duplicate package: ${dup}`)
  }
  for (const probe of scorecard.mutations.probes) {
    if (!probe.killed) {
      failures.push(
        `Mutation failed to trigger expected gate: ${probe.id} (expected /${probe.expectedPattern}/ in ${probe.expectedGate}; got "${probe.diagnosticSnippet}")`
      )
    }
  }

  const latencyBudget = baseline?.maxOptimisticP95Ms ?? scorecard.latency.budgetP95Ms
  if (scorecard.latency.optimisticInsertP95Ms > latencyBudget) {
    failures.push(
      `Optimistic insert p95 (${scorecard.latency.optimisticInsertP95Ms}ms) exceeded ${latencyBudget}ms budget`
    )
  }
  if (scorecard.latency.optimisticUpdateP95Ms > latencyBudget) {
    failures.push(
      `Optimistic update p95 (${scorecard.latency.optimisticUpdateP95Ms}ms) exceeded ${latencyBudget}ms budget`
    )
  }

  if (baseline) {
    const checkNames = new Set(scorecard.checks.map((c) => c.name))
    for (const expectedCheck of baseline.expectedChecks) {
      if (!checkNames.has(expectedCheck)) {
        failures.push(`Missing baseline check: ${expectedCheck}`)
      }
    }
    if (!skipMutations) {
      const probeIds = new Set(scorecard.mutations.probes.map((p) => p.id))
      for (const expectedProbe of baseline.expectedMutationProbes) {
        if (!probeIds.has(expectedProbe)) {
          failures.push(`Missing baseline mutation probe: ${expectedProbe}`)
        }
      }
    }
    const maxWebGzip = Math.ceil(baseline.bundle.webTotalGzipBytes * baseline.maxWebGzipGrowthRatio)
    if (scorecard.bundle.webTotalGzipBytes > maxWebGzip) {
      failures.push(
        `Web gzip bundle grew beyond tolerance: ${scorecard.bundle.webTotalGzipBytes} B > ${maxWebGzip} B (baseline ${baseline.bundle.webTotalGzipBytes} B)`
      )
    }
  }

  return failures
}

const program = Effect.gen(function* () {
  const args = new Set(process.argv.slice(2))
  const updateBaseline = args.has("--update-baseline")
  const skipMutations = args.has("--skip-mutations")
  const jsonOutput = args.has("--json")

  const checks: Array<CheckResult> = [
    runShellStep("typecheck", ["bun", "run", "typecheck"]),
    runShellStep("lint:types", ["bun", "run", "lint:types"]),
    runShellStep("lint:patterns", ["bun", "run", "lint:patterns"]),
    runShellStep("format:check", ["bun", "run", "format:check"]),
    runShellStep("knip", ["bun", "run", "knip"]),
    runShellStep("test", ["bun", "run", "test"]),
    runShellStep("build:web", ["bun", "run", "build:web"]),
    runShellStep("build:desktop", ["bun", "run", "build:desktop"])
  ]

  const catalogDrift = checkCatalogDrift()
  const duplicatePackages = checkDuplicatePackages()
  const probes = skipMutations ? [] : runMutationProbes(EXAMPLE_ROOT, REPO_ROOT)
  const bundle = measureBundleMetrics()
  const latency = yield* Effect.sync(() => measureOptimisticLatency())

  const scorecard = decodeScorecard({
    schemaVersion: 2,
    checks,
    catalogDrift: [...catalogDrift],
    duplicatePackages: [...duplicatePackages],
    mutations: {
      total: probes.length,
      killed: probes.filter((p) => p.killed).length,
      probes: [...probes]
    },
    bundle,
    latency
  })

  if (updateBaseline) {
    const nextBaseline = decodeBaseline({
      schemaVersion: 2,
      expectedChecks: checks.map((c) => c.name),
      expectedMutationProbes: probes.map((p) => p.id),
      bundle,
      maxWebGzipGrowthRatio: DEFAULT_MAX_BUNDLE_GROWTH_RATIO,
      maxOptimisticP95Ms: DEFAULT_MAX_OPTIMISTIC_P95_MS
    })
    writeFileSync(BASELINE_PATH, `${JSON.stringify(encodeBaseline(nextBaseline), null, 2)}\n`, "utf8")
  }

  const baseline = existsSync(BASELINE_PATH)
    ? decodeBaseline(JSON.parse(readFileSync(BASELINE_PATH, "utf8")))
    : undefined

  const failures = evaluateAgainstBaseline(scorecard, updateBaseline ? undefined : baseline, skipMutations)

  if (jsonOutput) {
    process.stdout.write(`${JSON.stringify({ scorecard: encodeScorecard(scorecard), failures }, null, 2)}\n`)
  } else {
    process.stdout.write("\nFactory Golden Example Evaluation (examples/field-notes)\n")
    process.stdout.write("--------------------------------------------------------\n")
    for (const check of scorecard.checks) {
      const icon = check.passed ? "PASS" : "FAIL"
      process.stdout.write(
        `  [${icon}] ${check.name.padEnd(14)} ${String(check.durationMs).padStart(5)}ms  ${check.summary}\n`
      )
    }
    process.stdout.write(
      `  [${catalogDrift.length === 0 ? "PASS" : "FAIL"}] catalog-drift  ${catalogDrift.length} mismatches\n`
    )
    process.stdout.write(
      `  [${duplicatePackages.length === 0 ? "PASS" : "FAIL"}] lock-dedup     ${duplicatePackages.length} duplicated watched packages\n`
    )
    if (!skipMutations) {
      process.stdout.write(
        `  [${scorecard.mutations.killed === scorecard.mutations.total ? "PASS" : "FAIL"}] mutations      ${scorecard.mutations.killed}/${scorecard.mutations.total} killed (pattern-verified)\n`
      )
      for (const probe of scorecard.mutations.probes) {
        process.stdout.write(
          `         ${probe.killed ? "KILLED" : "SURVIVED"} ${probe.id.padEnd(26)} (${probe.expectedGate}, ${probe.durationMs}ms)\n`
        )
      }
    }
    process.stdout.write(
      `  [INFO] bundle         web ${(scorecard.bundle.webTotalGzipBytes / 1024).toFixed(1)} kB gzip (js ${(scorecard.bundle.webJsGzipBytes / 1024).toFixed(1)} kB, css ${(scorecard.bundle.webCssGzipBytes / 1024).toFixed(1)} kB), desktop main ${(scorecard.bundle.desktopMainBytes / 1024).toFixed(1)} kB\n`
    )
    process.stdout.write(
      `  [INFO] instant-ux     insert p95 ${scorecard.latency.optimisticInsertP95Ms}ms, update p95 ${scorecard.latency.optimisticUpdateP95Ms}ms (budget <= ${scorecard.latency.budgetP95Ms}ms)\n`
    )
    if (failures.length > 0) {
      process.stdout.write("\nFailures:\n")
      for (const failure of failures) {
        process.stdout.write(`  - ${failure}\n`)
      }
    } else {
      process.stdout.write(`\nResult: PASS${updateBaseline ? " (baseline updated)" : ""}\n`)
    }
  }

  if (failures.length > 0) {
    process.exitCode = 1
  }
})

await Effect.runPromise(program)
