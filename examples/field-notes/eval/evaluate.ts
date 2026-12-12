import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { Effect, Schema } from "effect"
import { runMutationProbes } from "./mutations.ts"
import {
  type BundleMetrics,
  type CheckResult,
  decodeScorecard,
  encodeScorecard,
  type EvaluationScorecard,
  LatencyMetrics
} from "./scorecard.schema.ts"

const EXAMPLE_ROOT = resolve(import.meta.dir, "..")
const REPO_ROOT = resolve(EXAMPLE_ROOT, "../..")
const BASELINE_PATH = resolve(import.meta.dir, "baseline.json")

const BUNDLE_GROWTH_TOLERANCE = 1.15
const decodeLatency = Schema.decodeUnknownSync(LatencyMetrics)

interface PackageJsonShape {
  readonly workspaces?: { readonly catalog?: Record<string, string> }
  readonly overrides?: Record<string, string>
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
  const output = `${proc.stdout.toString()}\n${proc.stderr.toString()}`.trim()
  const tail = output.split("\n").filter(Boolean).slice(-2).join(" | ").slice(0, 180)
  return {
    name,
    passed: proc.exitCode === 0,
    durationMs,
    summary: proc.exitCode === 0 ? "ok" : tail || `exited ${proc.exitCode}`
  }
}

function checkCatalogDrift(): ReadonlyArray<string> {
  const rootPkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")) as PackageJsonShape
  const examplePkg = JSON.parse(readFileSync(join(EXAMPLE_ROOT, "package.json"), "utf8")) as PackageJsonShape
  const rootCatalog = rootPkg.workspaces?.catalog ?? {}
  const exampleCatalog = examplePkg.workspaces?.catalog ?? {}

  const drifts: Array<string> = []
  for (const [pkg, version] of Object.entries(exampleCatalog)) {
    const rootVersion = rootCatalog[pkg]
    if (!rootVersion) {
      drifts.push(`${pkg}: present in golden example (${version}) but missing from root catalog`)
    } else if (rootVersion !== version) {
      drifts.push(`${pkg}: golden example has ${version}, root catalog has ${rootVersion}`)
    }
  }
  for (const [pkg, value] of Object.entries(rootPkg.overrides ?? {})) {
    if (examplePkg.overrides?.[pkg] !== value) {
      drifts.push(
        `override ${pkg}: golden example has ${examplePkg.overrides?.[pkg] ?? "missing"}, root has ${value}`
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
  baseline: EvaluationScorecard | undefined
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
      failures.push(`Mutation survived: ${probe.id} (${probe.targetFile} -> ${probe.expectedGate})`)
    }
  }
  if (scorecard.latency.optimisticInsertP95Ms > scorecard.latency.budgetP95Ms) {
    failures.push(
      `Optimistic insert p95 (${scorecard.latency.optimisticInsertP95Ms}ms) exceeded ${scorecard.latency.budgetP95Ms}ms budget`
    )
  }
  if (scorecard.latency.optimisticUpdateP95Ms > scorecard.latency.budgetP95Ms) {
    failures.push(
      `Optimistic update p95 (${scorecard.latency.optimisticUpdateP95Ms}ms) exceeded ${scorecard.latency.budgetP95Ms}ms budget`
    )
  }
  if (baseline) {
    const maxWebGzip = Math.ceil(baseline.bundle.webTotalGzipBytes * BUNDLE_GROWTH_TOLERANCE)
    if (scorecard.bundle.webTotalGzipBytes > maxWebGzip) {
      failures.push(
        `Web gzip bundle grew beyond 15% tolerance: ${scorecard.bundle.webTotalGzipBytes} B > ${maxWebGzip} B (baseline ${baseline.bundle.webTotalGzipBytes} B)`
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
    schemaVersion: 1,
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
    writeFileSync(BASELINE_PATH, `${JSON.stringify(encodeScorecard(scorecard), null, 2)}\n`, "utf8")
  }

  const baseline = existsSync(BASELINE_PATH)
    ? decodeScorecard(JSON.parse(readFileSync(BASELINE_PATH, "utf8")))
    : undefined

  const failures = evaluateAgainstBaseline(scorecard, updateBaseline ? undefined : baseline)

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
        `  [${scorecard.mutations.killed === scorecard.mutations.total ? "PASS" : "FAIL"}] mutations      ${scorecard.mutations.killed}/${scorecard.mutations.total} killed\n`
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
