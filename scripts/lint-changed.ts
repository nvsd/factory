import { Console, Effect, Option, Schema, Semaphore } from "effect"
import { existsSync, mkdirSync, statSync } from "node:fs"
import { availableParallelism } from "node:os"
import { dirname } from "node:path"
import { parseArgs } from "node:util"

const CACHE_PATH = "node_modules/.cache/lint-changed.json"
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
const STATUS_LABEL = { cached: "CACHE", passed: "PASS", failed: "FAIL" } as const
const TEST_SUFFIXES = [".test.ts", ".test.tsx", ".spec.ts", ".spec.tsx"] as const

class LintChangedError extends Schema.TaggedError<LintChangedError, { readonly brand: unique symbol }>()(
  "LintChangedError",
  { message: Schema.String, cause: Schema.optional(Schema.Defect()) }
) {}

const CacheSchema = Schema.fromJsonString(
  Schema.Struct({ version: Schema.Literal(1), entries: Schema.Record(Schema.String, Schema.String) })
)
const PkgSchema = Schema.fromJsonString(Schema.Struct({ packageManager: Schema.optional(Schema.String) }))
const decodePkg = Schema.decodeEffect(PkgSchema)
const decodeCache = Schema.decodeOption(CacheSchema)
const encodeCache = Schema.encodeEffect(CacheSchema)

type StepSpec = { readonly name: string; readonly cmd: ReadonlyArray<string> }
type StepResult = {
  readonly name: string
  readonly status: "passed" | "cached" | "failed"
  readonly durationMs: number
  readonly output: string
  readonly stepKey: string
}

const fail = (message: string, cause?: unknown) => new LintChangedError({ message, cause })
const toError = (cause: unknown) => fail(cause instanceof Error ? cause.message : String(cause), cause)

const spawnCapture = (cmd: ReadonlyArray<string>) =>
  Effect.tryPromise({
    try: async () => {
      const started = performance.now()
      const proc = Bun.spawn([...cmd], { stdout: "pipe", stderr: "pipe" })
      const [stdout, stderr, exitCode] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited
      ])
      return { exitCode, stdout, stderr, durationMs: Math.round(performance.now() - started) }
    },
    catch: toError
  })

const git = (...args: ReadonlyArray<string>) => spawnCapture(["git", ...args])

const parseCli = (args: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const { values, positionals } = yield* Effect.try({
      try: () =>
        parseArgs({
          args: [...args],
          allowPositionals: true,
          options: {
            committed: { type: "boolean", default: false },
            compact: { type: "boolean", default: false },
            format: { type: "boolean", default: false },
            full: { type: "boolean", default: false },
            concurrency: { type: "string" }
          }
        }),
      catch: toError
    })
    if (positionals.length > 1) return yield* fail("Expected at most one [base-ref]")
    let concurrency = Math.max(1, Math.min(4, availableParallelism()))
    if (values.concurrency !== undefined) {
      if (!/^\d+$/.test(values.concurrency) || Number(values.concurrency) < 1) {
        return yield* fail(`Invalid --concurrency: ${values.concurrency}`)
      }
      concurrency = Number(values.concurrency)
    }
    return { ...values, baseRef: positionals[0], concurrency }
  })

const verifyBunVersion = Effect.gen(function* () {
  const raw = yield* Effect.tryPromise({ try: () => Bun.file("package.json").text(), catch: toError })
  const pm = (yield* decodePkg(raw).pipe(Effect.mapError(toError))).packageManager
  if (!pm?.startsWith("bun@")) return
  const expected = pm.slice(4).trim()
  const actual = process.versions.bun
  if (!Bun.semver.satisfies(actual, `^${expected}`)) {
    return yield* fail(`Incompatible Bun: packageManager requires ^${expected}, running ${actual}`)
  }
  if (actual !== expected) yield* Console.warn(`Warning: Bun ${actual} differs from bun@${expected}`)
})

const mergeBase = (ref: string) =>
  git("merge-base", "--", "HEAD", ref).pipe(
    Effect.flatMap((r) => (r.exitCode === 0 ? Effect.succeed(r.stdout.trim()) : fail(`Bad git ref: ${ref}`)))
  )

const resolveDiffFiles = (opts: { readonly baseRef: string | undefined; readonly committed: boolean }) =>
  Effect.gen(function* () {
    const hasHead = (yield* git("rev-parse", "--verify", "-q", "HEAD")).exitCode === 0
    if (!hasHead && opts.baseRef !== undefined) {
      return yield* fail(`Cannot compare against ${opts.baseRef} before first commit`)
    }
    let out = ""
    if (opts.committed) {
      if (!hasHead) return []
      let target = opts.baseRef
      if (target === undefined) {
        const up = (yield* git("rev-parse", "--verify", "-q", "@{upstream}")).exitCode === 0
        const prev = !up && (yield* git("rev-parse", "--verify", "-q", "HEAD~1")).exitCode === 0
        target = up ? "@{upstream}" : prev ? "HEAD~1" : EMPTY_TREE
      }
      const base = target === EMPTY_TREE ? EMPTY_TREE : yield* mergeBase(target)
      out = (yield* git("diff", "--name-only", "-z", "--diff-filter=ACMRT", base, "HEAD", "--")).stdout
    } else {
      if (hasHead) {
        const base = yield* mergeBase(opts.baseRef ?? "HEAD")
        out = (yield* git("diff", "--name-only", "-z", "--diff-filter=ACMRT", base, "--")).stdout
      }
      out += (yield* git("ls-files", "-z", "--others", "--exclude-standard")).stdout
    }
    return [...new Set(out.split("\0"))]
      .filter((f) => /\.tsx?$/.test(f) && !/^(examples|dist|coverage|node_modules)\//.test(f))
      .sort()
  })

function findColocatedTests(files: ReadonlyArray<string>): Array<string> {
  const tests = new Set<string>()
  for (const file of files) {
    if (/\.(test|spec)\.tsx?$/.test(file) && existsSync(file)) tests.add(file)
    else {
      const stem = file.replace(/\.tsx?$/, "")
      for (const s of TEST_SUFFIXES) if (existsSync(`${stem}${s}`)) tests.add(`${stem}${s}`)
    }
  }
  return [...tests].sort()
}

const computeTreeHash = Effect.gen(function* () {
  const [head, status] = yield* Effect.all(
    [git("rev-parse", "--verify", "-q", "HEAD"), git("status", "--porcelain=v1", "-z", "-uall")],
    { concurrency: 2 }
  )
  const hasher = new Bun.CryptoHasher("sha256")
  const headSha = head.exitCode === 0 ? head.stdout.trim() : "UNBORN"
  hasher.update(`${headSha}\0${process.versions.bun}\0${status.stdout}\0`)
  const paths = new Set(
    status.stdout
      .split("\0")
      .filter(Boolean)
      .map((e) => (e.length > 3 && e[2] === " " ? e.slice(3) : e))
      .filter(Boolean)
  )
  for (const path of [...paths].sort()) {
    hasher.update(`${path}\0`)
    if (existsSync(path) && statSync(path).isFile()) {
      hasher.update(yield* Effect.tryPromise({ try: () => Bun.file(path).bytes(), catch: toError }))
    } else hasher.update("MISSING")
    hasher.update("\0")
  }
  return hasher.digest("hex")
})

const emptyCache = (): typeof CacheSchema.Type => ({
  version: 1,
  entries: {}
})

const readCache = Effect.tryPromise({
  try: async () => {
    if (!existsSync(CACHE_PATH)) return emptyCache()
    const decoded = decodeCache(await Bun.file(CACHE_PATH).text())
    return Option.isSome(decoded)
      ? { version: 1 as const, entries: { ...decoded.value.entries } }
      : emptyCache()
  },
  catch: toError
})

const writeCache = Effect.fnUntraced(function* (entries: Record<string, string>) {
  const encoded = yield* encodeCache({ version: 1, entries }).pipe(Effect.mapError(toError))
  yield* Effect.tryPromise({
    try: async () => {
      mkdirSync(dirname(CACHE_PATH), { recursive: true })
      await Bun.write(CACHE_PATH, encoded)
    },
    catch: toError
  })
})

const main = Effect.fnUntraced(function* (args: ReadonlyArray<string>) {
  const opts = yield* parseCli(args)
  yield* verifyBunVersion
  const files = yield* resolveDiffFiles(opts)
  if (files.length === 0 && !opts.full) return yield* Console.log("No changed TypeScript files")
  if (opts.format && files.length > 0) {
    const fmt = yield* spawnCapture(["./node_modules/.bin/oxfmt", "--write", ...files])
    if (fmt.exitCode !== 0) return yield* fail(fmt.stderr || fmt.stdout || "oxfmt failed")
  }

  const testFiles = findColocatedTests(files)
  const steps: Array<StepSpec> = []
  if (files.length > 0) {
    steps.push(
      { name: "format:check", cmd: ["./node_modules/.bin/oxfmt", "--check", ...files] },
      { name: "lint:types", cmd: ["bun", "run", "lint:types", ...files] },
      { name: "lint:patterns", cmd: ["bun", "run", "lint:patterns", ...files] }
    )
    if (testFiles.length > 0)
      steps.push({ name: "test", cmd: ["./node_modules/.bin/vitest", "run", ...testFiles] })
  }
  if (opts.full) steps.push({ name: "knip", cmd: ["bun", "run", "knip"] })

  const [treeBefore, cache] = yield* Effect.all([computeTreeHash, readCache], { concurrency: 2 })
  const semaphore = yield* Semaphore.make(opts.concurrency)
  const results = yield* Effect.forEach(
    steps,
    (step) => {
      const stepKey = new Bun.CryptoHasher("sha256")
        .update(`${treeBefore}\0${step.name}\0${step.cmd.join("\0")}`)
        .digest("hex")
      if (cache.entries[step.name] === stepKey) {
        return Effect.succeed<StepResult>({
          name: step.name,
          status: "cached",
          durationMs: 0,
          output: "",
          stepKey
        })
      }
      return semaphore.withPermit(
        spawnCapture(step.cmd).pipe(
          Effect.map((res): StepResult => ({
            name: step.name,
            status: res.exitCode === 0 ? "passed" : "failed",
            durationMs: res.durationMs,
            output: [res.stdout.trim(), res.stderr.trim()].filter(Boolean).join("\n"),
            stepKey
          }))
        )
      )
    },
    { concurrency: "unbounded" }
  )

  if (treeBefore === (yield* computeTreeHash)) {
    const nextEntries = { ...cache.entries }
    for (const r of results) {
      if (r.status === "passed") nextEntries[r.name] = r.stepKey
      else if (r.status === "failed") delete nextEntries[r.name]
    }
    yield* writeCache(nextEntries)
  } else if (!opts.compact)
    yield* Console.log("Working tree changed during verification; skipping cache update")

  for (const r of results) {
    if (!opts.compact) yield* Console.log(`[${STATUS_LABEL[r.status]}] ${r.name} (${r.durationMs}ms)`)
    if (r.status === "failed" && r.output.length > 0) yield* Console.error(`--- ${r.name} ---\n${r.output}`)
  }
  const failed = results.filter((r) => r.status === "failed")
  const cachedCount = results.filter((r) => r.status === "cached").length
  yield* Console.log(
    `lint-changed: ${results.length - failed.length}/${results.length} passed (${cachedCount} cached, ${files.length} files)`
  )
  if (failed.length > 0) return yield* fail(`Failed steps: ${failed.map((f) => f.name).join(", ")}`)
})

if (import.meta.main) {
  await Effect.runPromise(
    main(Bun.argv.slice(2)).pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          console.error(error instanceof Error ? error.message : String(error))
          process.exitCode = 1
        })
      )
    )
  )
}
