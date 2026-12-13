import { Console, Effect, Schema } from "effect"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, renameSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { parseArgs } from "node:util"

class SyncReferenceReposError extends Schema.TaggedError<
  SyncReferenceReposError,
  { readonly brand: unique symbol }
>()("SyncReferenceReposError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect())
}) {}

const RepoEntrySchema = Schema.Struct({
  id: Schema.NonEmptyString,
  repository: Schema.NonEmptyString,
  ref: Schema.optional(Schema.NonEmptyString),
  latestRef: Schema.optional(Schema.NonEmptyString),
  prefix: Schema.optional(Schema.NonEmptyString),
  versionSourcePath: Schema.optional(Schema.NonEmptyString),
  packageVersionPath: Schema.optional(Schema.Array(Schema.NonEmptyString)),
  versionTagPrefix: Schema.optional(Schema.NonEmptyString)
})

const ManifestSchema = Schema.fromJsonString(
  Schema.Union([Schema.Array(RepoEntrySchema), Schema.Struct({ repos: Schema.Array(RepoEntrySchema) })])
)

const JsonUnknownSchema = Schema.fromJsonString(Schema.Unknown)
const decodeManifest = Schema.decodeUnknownEffect(ManifestSchema)
const decodeJsonUnknown = Schema.decodeUnknownEffect(JsonUnknownSchema)

type RepoEntry = typeof RepoEntrySchema.Type

interface SyncPlan {
  readonly id: string
  readonly repository: string
  readonly ref: string
  readonly prefix: string
}

const USAGE =
  "Usage: bun scripts/sync-reference-repos.ts [--repo <id>] [--latest] [--root <dir>] [--manifest <path>] [--dry-run]"

const fail = (message: string, cause?: unknown) => new SyncReferenceReposError({ message, cause })

const spawnGit = (cwd: string, args: ReadonlyArray<string>) =>
  Effect.tryPromise({
    try: async () => {
      const proc = Bun.spawn(["git", ...args], {
        cwd,
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe"
      })
      const [stdout, stderr, exitCode] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited
      ])
      return { stdout, stderr, exitCode }
    },
    catch: (cause: unknown) => fail(`Failed to spawn git ${args[0] ?? ""}`, cause)
  }).pipe(
    Effect.flatMap((res) =>
      res.exitCode === 0
        ? Effect.succeed(res.stdout.trim())
        : Effect.fail(fail(res.stderr.trim() || `git ${args[0] ?? ""} exited with code ${res.exitCode}`))
    )
  )

function validateSafePrefix(
  rootDir: string,
  entry: RepoEntry
): Effect.Effect<string, SyncReferenceReposError> {
  if (!/^[A-Za-z0-9._-]+$/u.test(entry.id) || entry.id === "." || entry.id === "..") {
    return Effect.fail(fail(`Invalid reference repo id "${entry.id}".`))
  }
  const prefix = entry.prefix ?? join(".repos", entry.id)
  const resolvedRoot = resolve(rootDir)
  const resolvedTarget = resolve(resolvedRoot, prefix)
  const rel = relative(resolvedRoot, resolvedTarget)
  if (rel.length === 0 || rel.startsWith("..") || resolve(rel) === rel) {
    return Effect.fail(fail(`Reference repo prefix "${prefix}" escapes root directory.`))
  }
  return Effect.succeed(prefix)
}

const resolveRef = Effect.fnUntraced(function* (rootDir: string, entry: RepoEntry, latest: boolean) {
  if (latest) return entry.latestRef ?? entry.ref ?? "main"
  if (entry.ref !== undefined) return entry.ref
  if (entry.versionSourcePath !== undefined && entry.packageVersionPath !== undefined) {
    const sourcePath = resolve(rootDir, entry.versionSourcePath)
    const raw = yield* Effect.try({
      try: () => readFileSync(sourcePath, "utf8"),
      catch: (cause: unknown) => fail(`Failed to read ${sourcePath} for "${entry.id}"`, cause)
    })
    let cursor = yield* decodeJsonUnknown(raw).pipe(
      Effect.mapError((cause) => fail(`Failed to parse JSON in ${sourcePath} for "${entry.id}"`, cause))
    )
    for (const key of entry.packageVersionPath) {
      if (typeof cursor !== "object" || cursor === null) {
        cursor = undefined
        break
      }
      cursor = Object.entries(cursor).find(([k]) => k === key)?.[1]
    }
    if (typeof cursor !== "string" || cursor.length === 0) {
      return yield* fail(
        `Missing version string at ${entry.packageVersionPath.join(".")} in ${sourcePath} for "${entry.id}".`
      )
    }
    return `${entry.versionTagPrefix ?? ""}${cursor}`
  }
  return entry.latestRef ?? "main"
})

const cloneShallowReadOnly = Effect.fnUntraced(function* (
  repoRoot: string,
  repository: string,
  ref: string,
  checkoutDir: string
) {
  const isSha = /^[0-9a-f]{7,40}$/iu.test(ref)
  if (!isSha) {
    yield* spawnGit(repoRoot, [
      "clone",
      "--quiet",
      "--depth=1",
      "--no-tags",
      "--single-branch",
      `--branch=${ref}`,
      repository,
      checkoutDir
    ])
    return
  }
  mkdirSync(checkoutDir, { recursive: true })
  yield* spawnGit(checkoutDir, ["init", "--quiet"])
  yield* spawnGit(checkoutDir, ["remote", "add", "origin", repository])
  yield* spawnGit(checkoutDir, ["fetch", "--quiet", "--depth=1", "--no-tags", "origin", ref])
  yield* spawnGit(checkoutDir, ["checkout", "--quiet", "--detach", "FETCH_HEAD"])
})

const syncPlan = Effect.fnUntraced(function* (rootDir: string, plan: SyncPlan) {
  const target = resolve(rootDir, plan.prefix)
  const parent = dirname(target)
  yield* Effect.try({
    try: () => mkdirSync(parent, { recursive: true }),
    catch: (cause: unknown) => fail(`Failed to create ${parent}`, cause)
  })

  const commit = yield* Effect.acquireUseRelease(
    Effect.try({
      try: () => mkdtempSync(join(parent, `.sync-${plan.id}-`)),
      catch: (cause: unknown) => fail(`Failed to create temp directory for "${plan.id}"`, cause)
    }),
    (tempDir) =>
      Effect.gen(function* () {
        const checkoutDir = join(tempDir, "checkout")
        yield* cloneShallowReadOnly(rootDir, plan.repository, plan.ref, checkoutDir)
        const sha = yield* spawnGit(checkoutDir, ["rev-parse", "HEAD"])
        yield* Effect.try({
          try: () => {
            rmSync(join(checkoutDir, ".git"), { recursive: true, force: true })
            rmSync(target, { recursive: true, force: true })
            renameSync(checkoutDir, target)
          },
          catch: (cause: unknown) => fail(`Failed to replace ${plan.prefix}`, cause)
        })
        return sha
      }),
    (tempDir) => Effect.sync(() => rmSync(tempDir, { recursive: true, force: true }))
  )

  yield* Console.log(`Synced ${plan.id} -> ${plan.prefix} (${plan.ref}, ${commit.slice(0, 12)}).`)
})

const main = Effect.fnUntraced(function* (args: ReadonlyArray<string>) {
  const parsed = yield* Effect.try({
    try: () =>
      parseArgs({
        args: [...args],
        allowPositionals: false,
        options: {
          repo: { type: "string" },
          latest: { type: "boolean", default: false },
          root: { type: "string" },
          manifest: { type: "string" },
          "dry-run": { type: "boolean", default: false },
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

  const rootDir = resolve(parsed.values.root ?? process.cwd())
  const manifestPath = resolve(rootDir, parsed.values.manifest ?? ".repos.json")
  if (!existsSync(manifestPath)) {
    if (parsed.values.manifest !== undefined) {
      return yield* fail(`Manifest not found: ${manifestPath}`)
    }
    yield* Console.log(`No .repos.json manifest found at ${manifestPath}; skipping reference repo sync.`)
    return
  }

  const manifestText = yield* Effect.try({
    try: () => readFileSync(manifestPath, "utf8"),
    catch: (cause: unknown) => fail(`Failed to read ${manifestPath}`, cause)
  })
  const decoded = yield* decodeManifest(manifestText).pipe(
    Effect.mapError((cause) => fail(`Invalid manifest JSON in ${manifestPath}`, cause))
  )
  const allEntries = "repos" in decoded ? decoded.repos : decoded
  const selected =
    parsed.values.repo !== undefined
      ? allEntries.filter((entry) => entry.id === parsed.values.repo)
      : allEntries

  if (parsed.values.repo !== undefined && selected.length === 0) {
    const known = allEntries.map((entry) => entry.id).join(", ") || "none"
    return yield* fail(`Unknown reference repo "${parsed.values.repo}". Available: ${known}.`)
  }
  if (selected.length === 0) {
    yield* Console.log("Manifest contains no reference repos; nothing to sync.")
    return
  }

  for (const entry of selected) {
    const prefix = yield* validateSafePrefix(rootDir, entry)
    const ref = yield* resolveRef(rootDir, entry, parsed.values.latest)
    const plan: SyncPlan = { id: entry.id, repository: entry.repository, ref, prefix }
    if (parsed.values["dry-run"]) {
      yield* Console.log(
        `[dry-run] Would sync ${plan.id} from ${plan.repository} (${plan.ref}) -> ${plan.prefix}`
      )
    } else {
      yield* syncPlan(rootDir, plan)
    }
  }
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
