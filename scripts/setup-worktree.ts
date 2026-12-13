import { Console, Effect, Schema } from "effect"
import { lstatSync, mkdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { parseArgs } from "node:util"

const ENV_FILES = [".env", ".env.local"] as const
const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const
const USAGE = "Usage: bun scripts/setup-worktree.ts [--root <dir>]"

class SetupWorktreeError extends Schema.TaggedError<SetupWorktreeError, { readonly brand: unique symbol }>()(
  "SetupWorktreeError",
  { message: Schema.String, cause: Schema.optional(Schema.Defect()) }
) {}

const fail = (message: string, cause?: unknown) => new SetupWorktreeError({ message, cause })

function parseMainWorktree(porcelainOutput: string): string | undefined {
  for (const line of porcelainOutput.split(/\r?\n/u)) {
    if (line.startsWith("worktree ")) {
      const path = line.slice("worktree ".length).trim()
      return path.length > 0 ? path : undefined
    }
  }
  return undefined
}

const findMainWorktree = Effect.fnUntraced(function* (worktree: string) {
  const result = yield* Effect.tryPromise({
    try: async () => {
      const proc = Bun.spawn(["git", "worktree", "list", "--porcelain"], {
        cwd: worktree,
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
    catch: (cause: unknown) => fail("Failed to run git worktree list", cause)
  })
  if (result.exitCode !== 0) {
    return yield* fail(result.stderr.trim() || `git worktree list exited with code ${result.exitCode}`)
  }
  return parseMainWorktree(result.stdout)
})

const runInstall = Effect.fnUntraced(function* (
  worktree: string,
  onChild: (proc: Bun.Subprocess | undefined) => void,
  wasCancelled: () => NodeJS.Signals | undefined
) {
  let tail = ""
  const exitCode = yield* Effect.tryPromise({
    try: async () => {
      const proc = Bun.spawn(["bun", "install", "--frozen-lockfile", "--ignore-scripts"], {
        cwd: worktree,
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe"
      })
      onChild(proc)
      const pump = async (stream: ReadableStream<Uint8Array>, target: NodeJS.WriteStream) => {
        const reader = stream.getReader()
        const decoder = new TextDecoder()
        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            const text = decoder.decode(value, { stream: true })
            target.write(text)
            tail = (tail + text).slice(-8_000)
          }
        } finally {
          reader.releaseLock()
        }
      }
      await Promise.all([pump(proc.stdout, process.stdout), pump(proc.stderr, process.stderr)])
      return await proc.exited
    },
    catch: (cause: unknown) => fail("Failed to run bun install", cause)
  }).pipe(Effect.ensuring(Effect.sync(() => onChild(undefined))))

  const signal = wasCancelled()
  if (signal !== undefined) {
    return yield* fail(`Cancelled by ${signal}.`)
  }
  if (exitCode !== 0) {
    const summary = tail.trimEnd().split("\n").slice(-30).join("\n")
    return yield* fail(summary || `bun install exited with code ${exitCode}.`)
  }
})

const checkFilesystemDevice = Effect.fnUntraced(function* (worktree: string, mainWorktree: string) {
  if (resolve(mainWorktree) === resolve(worktree)) return
  const diff = yield* Effect.try({
    try: () => statSync(worktree).dev !== statSync(mainWorktree).dev,
    catch: (cause: unknown) => fail("Failed to inspect filesystem device", cause)
  }).pipe(Effect.orElseSucceed(() => false))
  if (diff) {
    yield* Console.error(
      [
        "",
        "WARNING: this worktree is on a different filesystem device than the main worktree.",
        `  main:     ${mainWorktree}`,
        `  worktree: ${worktree}`,
        "Cross-filesystem clones/hardlinks cannot be shared; package installs may copy files.",
        ""
      ].join("\n")
    )
  }
})

const linkEnvFiles = Effect.fnUntraced(function* (worktree: string, mainWorktree: string) {
  if (resolve(mainWorktree) === resolve(worktree)) return
  for (const file of ENV_FILES) {
    const source = join(mainWorktree, file)
    const sourceStat = lstatSync(source, { throwIfNoEntry: false })
    if (!sourceStat) continue
    if (!sourceStat.isFile()) {
      yield* Console.error(`Skipping ${file}: ${source} is not a regular file.`)
      continue
    }
    const target = join(worktree, file)
    const existing = lstatSync(target, { throwIfNoEntry: false })
    if (existing) continue
    yield* Effect.try({
      try: () => {
        mkdirSync(dirname(target), { recursive: true })
        symlinkSync(source, target)
      },
      catch: (cause: unknown) => fail(`Failed to symlink ${file}`, cause)
    })
  }
})

const main = Effect.fnUntraced(function* (worktree: string) {
  const markerDir = join(worktree, ".factory")
  const runningMarker = join(markerDir, "setup-running")
  const doneMarker = join(markerDir, "setup-done")
  const failedMarker = join(markerDir, "setup-failed")

  let activeChild: Bun.Subprocess | undefined
  let cancelSignal: NodeJS.Signals | undefined
  let settled = false
  let failureDetail = ""

  const writeFinalMarker = (ok: boolean, detail: string) => {
    if (settled) return
    settled = true
    mkdirSync(markerDir, { recursive: true })
    if (ok) {
      writeFileSync(doneMarker, "")
    } else {
      writeFileSync(failedMarker, `${detail.trimEnd()}\n`)
    }
    rmSync(runningMarker, { force: true })
  }

  const handlers = new Map<NodeJS.Signals, () => void>()
  const onExit = (code: number) => {
    writeFinalMarker(code === 0, failureDetail || `Setup exited with code ${code}.`)
  }
  const onUncaught = (cause: unknown) => {
    failureDetail = cause instanceof Error ? (cause.stack ?? cause.message) : String(cause)
  }

  yield* Effect.acquireUseRelease(
    Effect.sync(() => {
      rmSync(doneMarker, { force: true })
      rmSync(failedMarker, { force: true })
      mkdirSync(markerDir, { recursive: true })
      writeFileSync(runningMarker, `${process.pid}\n`)
      process.on("uncaughtExceptionMonitor", onUncaught)
      process.on("exit", onExit)
      for (const signal of SIGNALS) {
        const handler = () => {
          cancelSignal = signal
          failureDetail = `Cancelled by ${signal}.`
          if (activeChild) activeChild.kill(signal)
          else process.exit(1)
        }
        handlers.set(signal, handler)
        process.on(signal, handler)
      }
    }),
    () =>
      Effect.gen(function* () {
        const mainWorktree = yield* findMainWorktree(worktree)
        yield* runInstall(
          worktree,
          (proc) => {
            activeChild = proc
          },
          () => cancelSignal
        )
        if (mainWorktree !== undefined) {
          yield* checkFilesystemDevice(worktree, mainWorktree)
          yield* linkEnvFiles(worktree, mainWorktree)
        }
      }).pipe(
        Effect.tap(() => Effect.sync(() => writeFinalMarker(true, ""))),
        Effect.tapError((error) =>
          Effect.sync(() => {
            failureDetail = error.message
            writeFinalMarker(false, error.message)
          })
        )
      ),
    () =>
      Effect.sync(() => {
        for (const [signal, handler] of handlers) {
          process.off(signal, handler)
        }
        process.off("exit", onExit)
        process.off("uncaughtExceptionMonitor", onUncaught)
        rmSync(runningMarker, { force: true })
      })
  )
})

if (import.meta.main) {
  const defaultWorktree = resolve(import.meta.dirname, "..")
  await Effect.runPromise(
    Effect.gen(function* () {
      const parsed = yield* Effect.try({
        try: () =>
          parseArgs({
            args: Bun.argv.slice(2),
            allowPositionals: false,
            options: {
              root: { type: "string" },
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
      yield* main(resolve(parsed.values.root ?? defaultWorktree))
    }).pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          console.error(error.message)
          process.exitCode = 1
        })
      )
    )
  )
}
