import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import type { MutationProbeResult } from "./scorecard.schema.ts"

interface MutationSpec {
  readonly id: string
  readonly targetFile: string
  readonly expectedGate: "typecheck" | "lint:types" | "lint:patterns" | "test"
  readonly expectedPattern: RegExp
  readonly testFile?: string
  readonly mutate: (content: string) => string
}

const WORKSPACE_DIRS = [
  "apps/desktop",
  "apps/server",
  "apps/web",
  "infra/cloud",
  "packages/contracts",
  "packages/observability"
] as const

const MUTATIONS: ReadonlyArray<MutationSpec> = [
  {
    id: "floating-effect",
    targetFile: "apps/server/src/notes.ts",
    expectedGate: "typecheck",
    expectedPattern: /effect\(floatingEffect\)/u,
    mutate: (src) =>
      src.replace(
        "return Effect.succeed(trimmed)",
        "Effect.succeed(trimmed)\n  return Effect.succeed(trimmed)"
      )
  },
  {
    id: "unreasoned-state-sync",
    targetFile: "apps/web/src/App.tsx",
    expectedGate: "lint:types",
    expectedPattern: /factory\(no-unreasoned-state-sync\)/u,
    mutate: (src) =>
      src
        .replace('import { useState } from "react"', 'import { useEffect, useState } from "react"')
        .replace(
          "const [title, setTitle] = useState(props.note.title)",
          "const [title, setTitle] = useState(props.note.title)\n  useEffect(() => {\n    document.title = title\n  }, [title])"
        )
  },
  {
    id: "real-time-wait-in-tests",
    targetFile: "apps/desktop/src/main/ipc.test.ts",
    expectedGate: "lint:types",
    expectedPattern: /factory\(no-real-time-wait-in-tests\)/u,
    mutate: (src) =>
      src.replace(
        "const { store, tokens } = makeMemoryPrefsStore()",
        "const { store, tokens } = makeMemoryPrefsStore()\n    yield* Effect.promise(() => Bun.sleep(1))"
      )
  },
  {
    id: "double-assertion",
    targetFile: "apps/desktop/src/main/ipc.ts",
    expectedGate: "lint:patterns",
    expectedPattern: /no-double-assertion/u,
    mutate: (src) =>
      src.replace(
        "if (!isTrustedSenderUrl(senderUrl)) {",
        "const raw = rawPayload as unknown as string\n  if (raw.length < 0 || !isTrustedSenderUrl(senderUrl)) {"
      )
  },
  {
    id: "auth-bypass",
    targetFile: "apps/server/src/rpc.ts",
    expectedGate: "test",
    expectedPattern: /UnauthorizedError/u,
    testFile: "apps/server/src/server.test.ts",
    mutate: (src) =>
      src.replace(
        'if (!actor.userId) return yield* new UnauthorizedError({ message: "Sign in required" })',
        'if (!actor.userId) return "bypassed-user"'
      )
  },
  {
    id: "conflict-bypass",
    targetFile: "apps/server/src/notes.ts",
    expectedGate: "test",
    expectedPattern: /NoteConflictError/u,
    testFile: "apps/server/src/server.test.ts",
    mutate: (src) =>
      src.replace(
        "if (existing.revision !== input.expectedRevision) {",
        "if (false && existing.revision !== input.expectedRevision) {"
      )
  },
  {
    id: "pii-leak",
    targetFile: "packages/observability/src/index.ts",
    expectedGate: "test",
    expectedPattern: /\[redacted\]/u,
    testFile: "packages/observability/src/index.test.ts",
    mutate: (src) =>
      src.replace('out[key] = SENSITIVE_KEY.test(key) ? "[redacted]" : scrubValue(value)', "out[key] = value")
  },
  {
    id: "desktop-ipc-origin-bypass",
    targetFile: "apps/desktop/src/main/ipc.ts",
    expectedGate: "test",
    expectedPattern: /Untrusted IPC sender origin/u,
    testFile: "apps/desktop/src/main/ipc.test.ts",
    mutate: (src) =>
      src.replace('if (url.startsWith("file://")) return true', "if (url.length >= 0) return true")
  },
  {
    id: "hsts-header-stripped",
    targetFile: "apps/server/src/worker.ts",
    expectedGate: "test",
    expectedPattern: /Strict-Transport-Security|max-age=63072000/u,
    testFile: "apps/server/src/server.test.ts",
    mutate: (src) =>
      src.replace(
        'headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")',
        'headers.delete("Strict-Transport-Security")'
      )
  }
]

function copyWithoutArtifacts(src: string, dest: string): void {
  cpSync(src, dest, {
    recursive: true,
    filter: (entry) => {
      const name = entry.split("/").at(-1) ?? ""
      return name !== "node_modules" && name !== "dist" && name !== "out" && name !== "coverage"
    }
  })
}

function linkWorkspaceNodeModules(sourceRoot: string, sandboxRoot: string): void {
  symlinkSync(join(sourceRoot, "node_modules"), join(sandboxRoot, "node_modules"), "dir")

  for (const workspace of WORKSPACE_DIRS) {
    const srcNm = join(sourceRoot, workspace, "node_modules")
    if (!existsSync(srcNm)) continue
    const dstNm = join(sandboxRoot, workspace, "node_modules")
    mkdirSync(dstNm, { recursive: true })
    for (const entry of readdirSync(srcNm)) {
      if (entry === "@field-notes") {
        const scopedDir = join(dstNm, "@field-notes")
        mkdirSync(scopedDir, { recursive: true })
        for (const pkg of readdirSync(join(srcNm, "@field-notes"))) {
          symlinkSync(join(sandboxRoot, "packages", pkg), join(scopedDir, pkg), "dir")
        }
      } else {
        symlinkSync(join(srcNm, entry), join(dstNm, entry), "dir")
      }
    }
  }
}

function createSandbox(exampleRoot: string, repoRoot: string): string {
  const sandboxRoot = mkdtempSync(join(tmpdir(), "factory-golden-eval-"))
  for (const dir of ["apps", "packages", "infra"]) {
    copyWithoutArtifacts(join(exampleRoot, dir), join(sandboxRoot, dir))
  }
  for (const file of ["package.json", "tsconfig.json", "vitest.config.ts", "oxfmt.json"]) {
    cpSync(join(exampleRoot, file), join(sandboxRoot, file))
  }
  const oxlintConfig = {
    $schema: "./node_modules/oxlint/configuration_schema.json",
    extends: [resolve(repoRoot, ".oxlintrc.json")],
    jsPlugins: [resolve(repoRoot, "packages/oxlint-plugin/index.ts")],
    ignorePatterns: ["**/dist/**", "**/out/**", "**/node_modules/**", "**/coverage/**"]
  }
  writeFileSync(join(sandboxRoot, "oxlint.json"), `${JSON.stringify(oxlintConfig, null, 2)}\n`)
  writeFileSync(join(sandboxRoot, ".gitignore"), "node_modules/\ndist/\nout/\ncoverage/\n")
  linkWorkspaceNodeModules(exampleRoot, sandboxRoot)
  return sandboxRoot
}

function commandForGate(spec: MutationSpec, sandboxRoot: string, repoRoot: string): ReadonlyArray<string> {
  const bin = (name: string) => join(sandboxRoot, "node_modules/.bin", name)
  switch (spec.expectedGate) {
    case "typecheck":
      return [bin("effect-tsgo"), "tsc", "--noEmit"]
    case "lint:types":
      return [
        bin("effect-tsgo"),
        "oxlint",
        "--config",
        join(sandboxRoot, "oxlint.json"),
        "--type-aware",
        "--deny-warnings",
        "--report-unused-disable-directives-severity=error",
        spec.targetFile
      ]
    case "lint:patterns":
      return [bin("ast-grep"), "scan", "--config", resolve(repoRoot, "sgconfig.yml"), spec.targetFile]
    case "test":
      return [bin("vitest"), "run", spec.testFile ?? ""]
  }
}

function runSingleProbe(spec: MutationSpec, exampleRoot: string, repoRoot: string): MutationProbeResult {
  const started = performance.now()
  const sandboxRoot = createSandbox(exampleRoot, repoRoot)
  try {
    const targetPath = join(sandboxRoot, spec.targetFile)
    const original = readFileSync(targetPath, "utf8")
    const mutated = spec.mutate(original)
    if (mutated === original) {
      return {
        id: spec.id,
        targetFile: spec.targetFile,
        expectedGate: spec.expectedGate,
        expectedPattern: spec.expectedPattern.source,
        killed: false,
        matchedExpected: false,
        durationMs: Math.round(performance.now() - started),
        diagnosticSnippet: "Mutation did not alter target file (stale probe pattern)"
      }
    }
    writeFileSync(targetPath, mutated, "utf8")

    const cmd = commandForGate(spec, sandboxRoot, repoRoot)
    const proc = Bun.spawnSync({
      cmd: [...cmd],
      cwd: sandboxRoot,
      stdout: "pipe",
      stderr: "pipe",
      timeout: 30_000
    })
    const combined = `${proc.stdout.toString()}\n${proc.stderr.toString()}`.trim()
    const matchedExpected = spec.expectedPattern.test(combined)
    const lines = combined
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
    const matchingLine =
      lines.find((line) => spec.expectedPattern.test(line)) ??
      lines.find((line) => !line.startsWith("$") && !line.startsWith("[warn]") && !line.startsWith("RUN ")) ??
      ""

    return {
      id: spec.id,
      targetFile: spec.targetFile,
      expectedGate: spec.expectedGate,
      expectedPattern: spec.expectedPattern.source,
      killed: proc.exitCode !== 0 && matchedExpected,
      matchedExpected,
      durationMs: Math.round(performance.now() - started),
      diagnosticSnippet: matchingLine.slice(0, 160)
    }
  } finally {
    rmSync(sandboxRoot, { recursive: true, force: true })
  }
}

export function runMutationProbes(exampleRoot: string, repoRoot: string): ReadonlyArray<MutationProbeResult> {
  return MUTATIONS.map((spec) => runSingleProbe(spec, exampleRoot, repoRoot))
}
