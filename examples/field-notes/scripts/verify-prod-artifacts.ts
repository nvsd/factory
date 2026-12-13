import { Console, Effect, Schema } from "effect"
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { parseArgs } from "node:util"

export const MAX_EAGER_CHUNKS = 8

class VerifyProdArtifactsError extends Schema.TaggedError<
  VerifyProdArtifactsError,
  { readonly brand: unique symbol }
>()("VerifyProdArtifactsError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect())
}) {}

export const ViteManifestEntrySchema = Schema.Struct({
  file: Schema.String,
  isEntry: Schema.optional(Schema.Boolean),
  imports: Schema.optional(Schema.Array(Schema.String)),
  dynamicImports: Schema.optional(Schema.Array(Schema.String))
})

export const ViteManifestSchema = Schema.Record(Schema.String, ViteManifestEntrySchema)

export type ViteManifestEntry = typeof ViteManifestEntrySchema.Type
export type ViteManifest = typeof ViteManifestSchema.Type

export interface ManifestCheckResult {
  readonly passed: boolean
  readonly entryCount: number
  readonly eagerChunks: ReadonlyArray<string>
  readonly maxEagerChunks: number
}

export interface PreloadViolation {
  readonly file: string
  readonly line: number
  readonly kind: "dynamic-import" | "forbidden-node-builtin" | "raw-node-exposure"
  readonly snippet: string
}

export interface PreloadScanResult {
  readonly passed: boolean
  readonly scannedFiles: ReadonlyArray<string>
  readonly violations: ReadonlyArray<PreloadViolation>
}

const decodeViteManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(ViteManifestSchema))
const fail = (message: string, cause?: unknown) => new VerifyProdArtifactsError({ message, cause })

const USAGE =
  "Usage: bun examples/field-notes/scripts/verify-prod-artifacts.ts [--manifest <path>] [--max-eager-chunks <n>] [--self-check]"

const CANDIDATE_MANIFESTS = [
  "apps/web/dist/.vite/manifest.json",
  "apps/web/dist/manifest.json",
  "apps/desktop/out/renderer/.vite/manifest.json",
  "apps/desktop/out/renderer/manifest.json"
] as const

const PRELOAD_DIRS = ["apps/desktop/src/preload", "apps/desktop/out/preload"] as const

const COMMENT_OR_STRING_PATTERN =
  /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/[^\n]*|\/\*[\s\S]*?\*\//gu
const DYNAMIC_IMPORT_PATTERN = /\bimport\s*\(/u
const FORBIDDEN_BUILTIN_PATTERN =
  /(?:from\s+|require\s*\(\s*|getBuiltinModule\s*\(\s*)["'](?:node:)?(?:child_process|fs(?:\/promises)?)["']/u
const EXPOSE_RAW_NODE_PATTERN = /\bexposeInMainWorld\s*\([\s\S]*?\b(?:child_process|fs|require)\b/u

export function stripCommentsPreservingLines(source: string): string {
  return source.replace(COMMENT_OR_STRING_PATTERN, (match) => {
    if (match.startsWith("//")) return ""
    if (match.startsWith("/*")) return match.replace(/[^\n]/gu, " ")
    return match
  })
}

export function collectEagerChunks(manifest: ViteManifest): ReadonlyArray<string> {
  const entries = new Map(Object.entries(manifest))
  const queue: Array<string> = []
  const visitedKeys = new Set<string>()
  const eagerFiles = new Set<string>()

  for (const [key, chunk] of entries) {
    if (chunk.isEntry) queue.push(key)
  }

  while (queue.length > 0) {
    const key = queue.shift()
    if (key === undefined || visitedKeys.has(key)) continue
    visitedKeys.add(key)
    const chunk = entries.get(key)
    if (chunk === undefined) continue
    eagerFiles.add(chunk.file)
    for (const importedKey of chunk.imports ?? []) {
      if (!visitedKeys.has(importedKey)) queue.push(importedKey)
    }
  }

  return [...eagerFiles]
}

export function checkViteManifest(
  manifest: ViteManifest,
  maxEagerChunks: number = MAX_EAGER_CHUNKS
): ManifestCheckResult {
  const entryCount = Object.values(manifest).filter((entry) => entry.isEntry === true).length
  const eagerChunks = collectEagerChunks(manifest)
  return {
    passed: eagerChunks.length <= maxEagerChunks,
    entryCount,
    eagerChunks,
    maxEagerChunks
  }
}

export function scanPreloadSource(file: string, source: string): ReadonlyArray<PreloadViolation> {
  const sanitized = stripCommentsPreservingLines(source)
  const lines = sanitized.split(/\r?\n/u)
  const violations: Array<PreloadViolation> = []

  for (const [index, lineText] of lines.entries()) {
    const line = index + 1
    if (DYNAMIC_IMPORT_PATTERN.test(lineText)) {
      violations.push({ file, line, kind: "dynamic-import", snippet: lineText.trim() })
    }
    if (FORBIDDEN_BUILTIN_PATTERN.test(lineText)) {
      violations.push({ file, line, kind: "forbidden-node-builtin", snippet: lineText.trim() })
    }
  }

  if (EXPOSE_RAW_NODE_PATTERN.test(sanitized)) {
    const matchIndex = sanitized.search(EXPOSE_RAW_NODE_PATTERN)
    const line = sanitized.slice(0, Math.max(0, matchIndex)).split(/\r?\n/u).length
    violations.push({
      file,
      line,
      kind: "raw-node-exposure",
      snippet: lines[line - 1]?.trim() ?? "contextBridge.exposeInMainWorld"
    })
  }

  return violations
}

function collectSourceFiles(dir: string): ReadonlyArray<string> {
  if (!existsSync(dir)) return []
  const collected: Array<string> = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) {
      collected.push(...collectSourceFiles(full))
    } else if (/\.[cm]?[jt]sx?$/u.test(entry)) {
      collected.push(full)
    }
  }
  return collected.sort()
}

export function scanPreloadDirectories(
  exampleRoot: string,
  preloadDirs: ReadonlyArray<string> = PRELOAD_DIRS
): PreloadScanResult {
  const scannedFiles: Array<string> = []
  const violations: Array<PreloadViolation> = []

  for (const dir of preloadDirs) {
    const absDir = resolve(exampleRoot, dir)
    for (const file of collectSourceFiles(absDir)) {
      const rel = relative(exampleRoot, file)
      scannedFiles.push(rel)
      const content = readFileSync(file, "utf8")
      violations.push(...scanPreloadSource(rel, content))
    }
  }

  return {
    passed: violations.length === 0,
    scannedFiles,
    violations
  }
}

export function runSelfCheck(): void {
  const cleanManifest: ViteManifest = {
    "src/main.tsx": {
      file: "assets/main.js",
      isEntry: true,
      imports: ["_vendor.js"],
      dynamicImports: [
        "src/lazy-1.tsx",
        "src/lazy-2.tsx",
        "src/lazy-3.tsx",
        "src/lazy-4.tsx",
        "src/lazy-5.tsx",
        "src/lazy-6.tsx",
        "src/lazy-7.tsx",
        "src/lazy-8.tsx"
      ]
    },
    "_vendor.js": { file: "assets/vendor.js" },
    "src/lazy-1.tsx": { file: "assets/lazy-1.js" }
  }
  const cleanResult = checkViteManifest(cleanManifest)
  assert.equal(cleanResult.passed, true)
  assert.deepEqual(cleanResult.eagerChunks, ["assets/main.js", "assets/vendor.js"])

  const bloatedManifest: ViteManifest = {
    "src/main.tsx": {
      file: "assets/main.js",
      isEntry: true,
      imports: ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"]
    },
    c1: { file: "assets/c1.js" },
    c2: { file: "assets/c2.js" },
    c3: { file: "assets/c3.js" },
    c4: { file: "assets/c4.js" },
    c5: { file: "assets/c5.js" },
    c6: { file: "assets/c6.js" },
    c7: { file: "assets/c7.js" },
    c8: { file: "assets/c8.js" }
  }
  const bloatedResult = checkViteManifest(bloatedManifest)
  assert.equal(bloatedResult.passed, false)
  assert.equal(bloatedResult.eagerChunks.length, 9)

  const safePreload = [
    'import { contextBridge, ipcRenderer } from "electron"',
    "// import() in a comment should be ignored",
    'contextBridge.exposeInMainWorld("desktop", { invoke: (req: string) => ipcRenderer.invoke("ipc", req) })'
  ].join("\n")
  assert.deepEqual(scanPreloadSource("safe.ts", safePreload), [])

  const unsafePreload = [
    'import { execSync } from "node:child_process"',
    'const fsMod = require("fs")',
    'const lazy = () => import("./secret.ts")',
    'contextBridge.exposeInMainWorld("danger", { fs: fsMod, execSync })'
  ].join("\n")
  const violations = scanPreloadSource("unsafe.ts", unsafePreload)
  assert.equal(
    violations.some((v) => v.kind === "forbidden-node-builtin"),
    true
  )
  assert.equal(
    violations.some((v) => v.kind === "dynamic-import"),
    true
  )
  assert.equal(
    violations.some((v) => v.kind === "raw-node-exposure"),
    true
  )
}

export const verifyProdArtifacts = Effect.fnUntraced(function* (options?: {
  readonly exampleRoot?: string
  readonly manifestPath?: string
  readonly maxEagerChunks?: number
}) {
  const exampleRoot = resolve(options?.exampleRoot ?? join(import.meta.dirname, ".."))
  const maxEagerChunks = options?.maxEagerChunks ?? MAX_EAGER_CHUNKS
  const explicitManifest =
    options?.manifestPath !== undefined ? resolve(exampleRoot, options.manifestPath) : undefined

  const discoveredManifest =
    explicitManifest ??
    CANDIDATE_MANIFESTS.map((candidate) => resolve(exampleRoot, candidate)).find((candidate) =>
      existsSync(candidate)
    )

  if (explicitManifest !== undefined && !existsSync(explicitManifest)) {
    return yield* fail(`Vite manifest not found at ${explicitManifest}`)
  }

  let manifestPassed = true
  if (discoveredManifest !== undefined) {
    const raw = yield* Effect.try({
      try: () => readFileSync(discoveredManifest, "utf8"),
      catch: (cause: unknown) => fail(`Failed to read Vite manifest ${discoveredManifest}`, cause)
    })
    const manifest = yield* decodeViteManifest(raw).pipe(
      Effect.mapError((cause) => fail(`Invalid Vite manifest JSON at ${discoveredManifest}`, cause))
    )
    const result = checkViteManifest(manifest, maxEagerChunks)
    manifestPassed = result.passed
    yield* Console.log(
      `Vite manifest (${relative(exampleRoot, discoveredManifest)}): ${result.eagerChunks.length}/${result.maxEagerChunks} eager chunks (${result.passed ? "PASS" : "FAIL"}).`
    )
  } else {
    yield* Console.log("Vite manifest: not present (skipped).")
  }

  const preloadResult = scanPreloadDirectories(exampleRoot)
  if (preloadResult.scannedFiles.length === 0) {
    return yield* fail("No preload files found under apps/desktop/src/preload.")
  }

  yield* Console.log(
    `Preload scan (${preloadResult.scannedFiles.length} file(s)): ${preloadResult.violations.length} violation(s) (${preloadResult.passed ? "PASS" : "FAIL"}).`
  )
  for (const v of preloadResult.violations) {
    yield* Console.error(`  [${v.kind}] ${v.file}:${v.line} -> ${v.snippet}`)
  }

  if (!manifestPassed || !preloadResult.passed) {
    return yield* fail("Production artifact verification failed.")
  }
})

const main = Effect.fnUntraced(function* (args: ReadonlyArray<string>) {
  const parsed = yield* Effect.try({
    try: () =>
      parseArgs({
        args: [...args],
        allowPositionals: false,
        options: {
          manifest: { type: "string" },
          "max-eager-chunks": { type: "string" },
          "self-check": { type: "boolean", default: false },
          help: { type: "boolean", short: "h", default: false }
        }
      }),
    catch: (cause: unknown) =>
      fail(`${USAGE}\n${cause instanceof Error ? cause.message : String(cause)}`, cause)
  })
  if (parsed.values.help) {
    yield* Console.log(USAGE)
    return
  }
  if (parsed.values["self-check"]) {
    yield* Effect.try({
      try: () => runSelfCheck(),
      catch: (cause: unknown) =>
        fail(`Self-check failed: ${cause instanceof Error ? cause.message : String(cause)}`, cause)
    })
    yield* Console.log("verify-prod-artifacts self-check passed.")
    return
  }

  const rawBudget = parsed.values["max-eager-chunks"]
  let maxEagerChunks = MAX_EAGER_CHUNKS
  if (rawBudget !== undefined) {
    if (!/^\d+$/u.test(rawBudget) || Number(rawBudget) < 1) {
      return yield* fail(`Invalid --max-eager-chunks: ${rawBudget}`)
    }
    maxEagerChunks = Number(rawBudget)
  }

  yield* verifyProdArtifacts({
    ...(parsed.values.manifest !== undefined ? { manifestPath: parsed.values.manifest } : {}),
    maxEagerChunks
  })
})

if (import.meta.main) {
  await Effect.runPromise(
    main(Bun.argv.slice(2)).pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          console.error(error.message)
          process.exitCode = 1
        })
      )
    )
  )
}
