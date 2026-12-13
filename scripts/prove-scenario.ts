import { Console, Effect, Schema } from "effect"
import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

class ProveScenarioError extends Schema.TaggedError<ProveScenarioError, { readonly brand: unique symbol }>()(
  "ProveScenarioError",
  { message: Schema.String, cause: Schema.optional(Schema.Defect()) }
) {}

interface CommandResult {
  readonly exitCode: number
  readonly stdout: string
  readonly stderr: string
  readonly durationMs: number
}

interface SideOutcome {
  readonly refLabel: string
  readonly sha: string
  readonly exitCode: number
  readonly durationMs: number
  readonly outputTail: string
}

const fail = (message: string, cause?: unknown) => new ProveScenarioError({ message, cause })
const USAGE = "Usage: bun scripts/prove-scenario.ts <test-file-or-cmd> [--base <ref>]"

const spawnCommand = (cmd: ReadonlyArray<string>, cwd: string) =>
  Effect.tryPromise({
    try: async (): Promise<CommandResult> => {
      const started = performance.now()
      const proc = Bun.spawn([...cmd], { cwd, stdin: "ignore", stdout: "pipe", stderr: "pipe" })
      const [stdout, stderr, exitCode] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited
      ])
      return { exitCode, stdout, stderr, durationMs: Math.round(performance.now() - started) }
    },
    catch: (cause: unknown) => fail(`Failed to run command: ${cmd.join(" ")}`, cause)
  })

const git = (repoRoot: string, ...args: ReadonlyArray<string>) =>
  spawnCommand(["git", ...args], repoRoot).pipe(
    Effect.flatMap((res) =>
      res.exitCode === 0
        ? Effect.succeed(res.stdout.trim())
        : Effect.fail(fail(res.stderr.trim() || `git ${args[0] ?? ""} exited with code ${res.exitCode}`))
    )
  )

const gitOptional = (repoRoot: string, ...args: ReadonlyArray<string>) =>
  spawnCommand(["git", ...args], repoRoot).pipe(
    Effect.map((res) => (res.exitCode === 0 ? res.stdout.trim() : undefined))
  )

function resolveReproCommand(target: string, cwd: string): ReadonlyArray<string> {
  if (!/\s/u.test(target) && /\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(target)) {
    const localVitest = join(cwd, "node_modules/.bin/vitest")
    return existsSync(localVitest) ? [localVitest, "run", target] : ["bunx", "vitest", "run", target]
  }
  if (!/\s/u.test(target) && /\.[cm]?[jt]sx?$/u.test(target)) {
    return ["bun", target]
  }
  return ["sh", "-c", target]
}

const resolveBaseRef = Effect.fnUntraced(function* (repoRoot: string, explicitBase: string | undefined) {
  if (explicitBase !== undefined) {
    const sha = yield* git(repoRoot, "rev-parse", "--verify", `${explicitBase}^{commit}`)
    return { ref: explicitBase, sha }
  }
  const headSha = yield* git(repoRoot, "rev-parse", "--verify", "HEAD^{commit}")
  const mainSha = yield* gitOptional(repoRoot, "rev-parse", "--verify", "-q", "main^{commit}")
  const dirty = ((yield* gitOptional(repoRoot, "status", "--porcelain")) ?? "").length > 0
  if (mainSha !== undefined && (mainSha !== headSha || dirty)) {
    return { ref: "main", sha: mainSha }
  }
  const parentSha = yield* gitOptional(repoRoot, "rev-parse", "--verify", "-q", "HEAD~1^{commit}")
  if (parentSha !== undefined) {
    return { ref: "HEAD~1", sha: parentSha }
  }
  if (mainSha !== undefined) {
    return { ref: "main", sha: mainSha }
  }
  return yield* fail("Could not infer base ref (neither main nor HEAD~1 resolved). Pass --base <ref>.")
})

const withBaseWorktree = Effect.fnUntraced(function* <A, E>(
  repoRoot: string,
  sha: string,
  use: (worktreeDir: string) => Effect.Effect<A, E>
) {
  const worktreeDir = yield* Effect.try({
    try: () => mkdtempSync(join(tmpdir(), "factory-prove-")),
    catch: (cause: unknown) => fail("Failed to create temporary worktree directory", cause)
  })
  const cleanup = gitOptional(repoRoot, "worktree", "remove", "--force", worktreeDir).pipe(
    Effect.andThen(Effect.sync(() => rmSync(worktreeDir, { recursive: true, force: true }))),
    Effect.andThen(gitOptional(repoRoot, "worktree", "prune")),
    Effect.asVoid
  )
  return yield* Effect.acquireUseRelease(
    git(repoRoot, "worktree", "add", "--quiet", "--detach", "--force", worktreeDir, sha).pipe(
      Effect.as(worktreeDir)
    ),
    (dir) =>
      Effect.gen(function* () {
        if (existsSync(join(dir, "bun.lock")) && !existsSync(join(dir, "node_modules"))) {
          const install = yield* spawnCommand(
            ["bun", "install", "--frozen-lockfile", "--ignore-scripts"],
            dir
          )
          if (install.exitCode !== 0) {
            return yield* fail(
              install.stderr.trim() || `bun install in base worktree failed (exit ${install.exitCode})`
            )
          }
        }
        return yield* use(dir)
      }),
    () => cleanup
  )
})

function tailOutput(result: CommandResult): string {
  return [result.stdout.trim(), result.stderr.trim()]
    .filter(Boolean)
    .join("\n")
    .split("\n")
    .slice(-15)
    .join("\n")
}

function formatSummary(target: string, base: SideOutcome, head: SideOutcome) {
  const baseFailed = base.exitCode !== 0
  const headPassed = head.exitCode === 0
  const proven = baseFailed && headPassed

  let verdict: string
  if (proven) {
    verdict = `Proven: \`${base.refLabel}\` failed (exit ${base.exitCode}) and working tree passed (exit 0).`
  } else if (!baseFailed && headPassed) {
    verdict = `Not proven: \`${base.refLabel}\` passed (exit 0), so the command did not reproduce the bug on base.`
  } else if (!baseFailed) {
    verdict = `Not proven: \`${base.refLabel}\` passed (exit 0) while working tree failed (exit ${head.exitCode}).`
  } else {
    verdict = `Not proven: \`${base.refLabel}\` failed (exit ${base.exitCode}) and working tree still failed (exit ${head.exitCode}).`
  }

  const baseStatus = baseFailed ? "FAIL (reproduced)" : "PASS (did not reproduce)"
  const headStatus = headPassed ? "PASS (fixed)" : "FAIL (still failing)"
  const markdown = [
    "### Scenario Proof",
    "",
    `**Target:** \`${target}\``,
    `**Verdict:** ${verdict}`,
    "",
    "| Side | Ref | Exit Code | Status | Duration |",
    "| --- | --- | --- | --- | --- |",
    `| Base | \`${base.refLabel}\` (\`${base.sha.slice(0, 10)}\`) | ${base.exitCode} | ${baseStatus} | ${base.durationMs}ms |`,
    `| Head | \`${head.refLabel}\` (\`${head.sha.slice(0, 10)}\`) | ${head.exitCode} | ${headStatus} | ${head.durationMs}ms |`,
    ""
  ].join("\n")

  return { proven, markdown }
}

const main = Effect.fnUntraced(function* (args: ReadonlyArray<string>) {
  const parsed = yield* Effect.try({
    try: () =>
      parseArgs({
        args: [...args],
        allowPositionals: true,
        options: {
          base: { type: "string" },
          help: { type: "boolean", short: "h", default: false }
        }
      }),
    catch: (cause: unknown) =>
      fail(`${USAGE}\n${cause instanceof Error ? cause.message : String(cause)}`, cause)
  })
  if (parsed.values.help) {
    yield* Console.log(USAGE)
    return 0
  }
  const target = parsed.positionals[0]
  if (target === undefined || parsed.positionals.length > 1) {
    return yield* fail(USAGE)
  }

  const repoRoot = yield* git(resolve(process.cwd()), "rev-parse", "--show-toplevel")
  const baseTarget = yield* resolveBaseRef(repoRoot, parsed.values.base)
  const headSha = yield* git(repoRoot, "rev-parse", "--verify", "HEAD^{commit}")

  const baseResult = yield* withBaseWorktree(repoRoot, baseTarget.sha, (worktreeDir) =>
    spawnCommand(resolveReproCommand(target, worktreeDir), worktreeDir)
  )
  const headResult = yield* spawnCommand(resolveReproCommand(target, repoRoot), repoRoot)

  const baseOutcome: SideOutcome = {
    refLabel: baseTarget.ref,
    sha: baseTarget.sha,
    exitCode: baseResult.exitCode,
    durationMs: baseResult.durationMs,
    outputTail: tailOutput(baseResult)
  }
  const headOutcome: SideOutcome = {
    refLabel: "working-tree",
    sha: headSha,
    exitCode: headResult.exitCode,
    durationMs: headResult.durationMs,
    outputTail: tailOutput(headResult)
  }

  const { proven, markdown } = formatSummary(target, baseOutcome, headOutcome)
  yield* Console.log(markdown)
  if (!proven && headOutcome.outputTail.length > 0) {
    yield* Console.error(`--- Head output tail ---\n${headOutcome.outputTail}`)
  }
  return proven ? 0 : 1
})

if (import.meta.main) {
  await Effect.runPromise(
    main(Bun.argv.slice(2)).pipe(
      Effect.map((exitCode) => {
        process.exitCode = exitCode
      }),
      Effect.catch((error) =>
        Effect.sync(() => {
          console.error(error.message)
          process.exitCode = 2
        })
      )
    )
  )
}
