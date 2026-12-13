import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

const WORKFLOWS_DIR = resolve(import.meta.dirname, "../workflows")
const PINNED_ACTION_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*@[0-9a-f]{40}$/
const PR_HEAD_REF_RE = /github\.event\.pull_request\.head|github\.head_ref|refs\/pull\//

type PermissionState = "read-only" | "write" | "unspecified"

type CheckoutStep = {
  readonly line: number
  readonly uses: string
  readonly persistCredentialsFalse: boolean
  readonly ref: string | undefined
}

type WorkflowJob = {
  readonly name: string
  readonly permissions: PermissionState
  readonly checkouts: ReadonlyArray<CheckoutStep>
}

type ParsedWorkflow = {
  readonly usesRefs: ReadonlyArray<{ readonly line: number; readonly ref: string }>
  readonly hasPullRequestTarget: boolean
  readonly topPermissions: PermissionState
  readonly jobs: ReadonlyArray<WorkflowJob>
}

function stripYamlComment(line: string): string {
  let quote: "'" | '"' | undefined
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quote !== undefined) {
      if (ch === quote && line[i - 1] !== "\\") quote = undefined
      continue
    }
    if (ch === "'" || ch === '"') {
      quote = ch
      continue
    }
    if (ch === "#" && (i === 0 || /\s/.test(line[i - 1] ?? ""))) {
      return line.slice(0, i)
    }
  }
  return line
}

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim()
  }
  return trimmed
}

function indentOf(line: string): number {
  let count = 0
  while (count < line.length && line[count] === " ") count++
  return count
}

function classifyPermissions(
  lines: ReadonlyArray<string>,
  startIdx: number,
  baseIndent: number
): PermissionState {
  const firstLine = stripYamlComment(lines[startIdx] ?? "").trim()
  const inlineVal = firstLine.slice("permissions:".length).trim()
  if (inlineVal === "read-all") return "read-only"
  if (inlineVal === "write-all") return "write"
  if (inlineVal.startsWith("{")) {
    if (/\bwrite\b/.test(inlineVal)) return "write"
    if (/\b(?:read|none)\b/.test(inlineVal)) return "read-only"
    return "unspecified"
  }

  let sawEntry = false
  for (let i = startIdx + 1; i < lines.length; i++) {
    const cleaned = stripYamlComment(lines[i] ?? "")
    if (cleaned.trim().length === 0) continue
    const indent = indentOf(cleaned)
    if (indent <= baseIndent) break
    const match = /^\s*[A-Za-z0-9_-]+\s*:\s*(\S+)\s*$/.exec(cleaned)
    if (match === null) continue
    sawEntry = true
    const level = unquoteYamlScalar(match[1] ?? "")
    if (level === "write") return "write"
    if (level !== "read" && level !== "none") return "write"
  }

  return sawEntry ? "read-only" : "unspecified"
}

function parseWorkflow(content: string): ParsedWorkflow {
  const lines = content.split(/\r?\n/)
  const usesRefs: Array<{ readonly line: number; readonly ref: string }> = []
  let hasPullRequestTarget = false
  let topPermissions: PermissionState = "unspecified"
  const jobs: Array<WorkflowJob> = []

  let section: "root" | "on" | "jobs" = "root"
  let blockScalarIndent: number | undefined
  let currentJob:
    | {
        name: string
        indent: number
        permissions: PermissionState
        checkouts: Array<CheckoutStep>
      }
    | undefined
  let currentStep:
    | {
        line: number
        indent: number
        uses: string | undefined
        inWith: boolean
        withIndent: number
        persistCredentialsFalse: boolean
        ref: string | undefined
      }
    | undefined

  const flushStep = () => {
    if (currentJob !== undefined && currentStep?.uses?.startsWith("actions/checkout") === true) {
      currentJob.checkouts.push({
        line: currentStep.line,
        uses: currentStep.uses,
        persistCredentialsFalse: currentStep.persistCredentialsFalse,
        ref: currentStep.ref
      })
    }
    currentStep = undefined
  }

  const flushJob = () => {
    flushStep()
    if (currentJob !== undefined) {
      jobs.push({
        name: currentJob.name,
        permissions: currentJob.permissions,
        checkouts: currentJob.checkouts
      })
    }
    currentJob = undefined
  }

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i] ?? ""
    if (blockScalarIndent !== undefined) {
      if (rawLine.trim().length === 0 || indentOf(rawLine) > blockScalarIndent) continue
      blockScalarIndent = undefined
    }

    const cleaned = stripYamlComment(rawLine)
    const trimmed = cleaned.trim()
    if (trimmed.length === 0) continue

    const indent = indentOf(cleaned)

    if (indent === 0) {
      flushJob()
      if (/^on\s*:/.test(trimmed)) {
        section = "on"
        if (/\bpull_request_target\b/.test(trimmed)) hasPullRequestTarget = true
      } else if (trimmed === "jobs:") {
        section = "jobs"
      } else {
        section = "root"
        if (/^permissions\s*:/.test(trimmed)) {
          topPermissions = classifyPermissions(lines, i, 0)
        }
      }
    } else if (section === "on" && /\bpull_request_target\b/.test(trimmed)) {
      hasPullRequestTarget = true
    } else if (section === "jobs") {
      if (indent === 2 && /^[A-Za-z0-9_-]+\s*:\s*$/.test(trimmed)) {
        flushJob()
        currentJob = {
          name: trimmed.slice(0, -1).trim(),
          indent: 2,
          permissions: "unspecified",
          checkouts: []
        }
      } else if (currentJob !== undefined) {
        if (indent === 4 && /^permissions\s*:/.test(trimmed)) {
          currentJob.permissions = classifyPermissions(lines, i, 4)
        }

        if (currentStep !== undefined && indent <= currentStep.indent && !trimmed.startsWith("- ")) {
          flushStep()
        }

        const stepStart = /^-\s*(.*)$/.exec(trimmed)
        if (stepStart !== null && indent >= 4 && indent <= 8) {
          flushStep()
          currentStep = {
            line: i + 1,
            indent,
            uses: undefined,
            inWith: false,
            withIndent: -1,
            persistCredentialsFalse: false,
            ref: undefined
          }
          const rest = (stepStart[1] ?? "").trim()
          const usesMatch = /^uses\s*:\s*(.+)$/.exec(rest)
          if (usesMatch !== null) {
            const ref = unquoteYamlScalar(usesMatch[1] ?? "")
            currentStep.uses = ref
            usesRefs.push({ line: i + 1, ref })
          }
        } else {
          const usesMatch = /^uses\s*:\s*(.+)$/.exec(trimmed)
          if (usesMatch !== null) {
            const ref = unquoteYamlScalar(usesMatch[1] ?? "")
            usesRefs.push({ line: i + 1, ref })
            if (currentStep !== undefined) currentStep.uses = ref
          } else if (currentStep !== undefined) {
            if (/^with\s*:\s*$/.test(trimmed)) {
              currentStep.inWith = true
              currentStep.withIndent = indent
            } else if (currentStep.inWith) {
              if (indent <= currentStep.withIndent) {
                currentStep.inWith = false
              } else {
                const persistMatch = /^persist-credentials\s*:\s*(.+)$/.exec(trimmed)
                if (persistMatch !== null && unquoteYamlScalar(persistMatch[1] ?? "") === "false") {
                  currentStep.persistCredentialsFalse = true
                }
                const refMatch = /^ref\s*:\s*(.+)$/.exec(trimmed)
                if (refMatch !== null) {
                  currentStep.ref = unquoteYamlScalar(refMatch[1] ?? "")
                }
              }
            }
          }
        }
      }
    }

    if (/:\s*[|>][+-]?\s*$/.test(trimmed)) {
      blockScalarIndent = indent
    }
  }

  flushJob()
  return { usesRefs, hasPullRequestTarget, topPermissions, jobs }
}

function findWorkflowViolations(fileName: string, content: string): Array<string> {
  const parsed = parseWorkflow(content)
  const violations: Array<string> = []

  for (const entry of parsed.usesRefs) {
    if (entry.ref.startsWith("./")) continue
    if (!PINNED_ACTION_RE.test(entry.ref)) {
      violations.push(`${fileName}:${entry.line} uses unpinned action "${entry.ref}"`)
    }
  }

  for (const job of parsed.jobs) {
    const effectivePermissions = job.permissions !== "unspecified" ? job.permissions : parsed.topPermissions
    const hasReadOnlyPermissions = effectivePermissions === "read-only"

    for (const checkout of job.checkouts) {
      if (!checkout.persistCredentialsFalse && !hasReadOnlyPermissions) {
        violations.push(
          `${fileName}:${checkout.line} job "${job.name}" runs ${checkout.uses} without persist-credentials: false or read-only permissions`
        )
      }

      if (
        parsed.hasPullRequestTarget &&
        checkout.ref !== undefined &&
        PR_HEAD_REF_RE.test(checkout.ref) &&
        !hasReadOnlyPermissions
      ) {
        violations.push(
          `${fileName}:${checkout.line} pull_request_target job "${job.name}" checks out PR head (${checkout.ref}) without read-only permissions`
        )
      }
    }
  }

  return violations
}

function listWorkflowFiles(): Array<string> {
  return readdirSync(WORKFLOWS_DIR)
    .filter((name) => name.endsWith(".yml"))
    .sort()
}

describe("GitHub workflow security invariants", () => {
  it("pins every external uses: reference to a 40-char commit SHA", () => {
    const files = listWorkflowFiles()
    expect(files.length).toBeGreaterThan(0)

    const unpinned: Array<string> = []
    for (const file of files) {
      const parsed = parseWorkflow(readFileSync(join(WORKFLOWS_DIR, file), "utf8"))
      for (const entry of parsed.usesRefs) {
        if (!entry.ref.startsWith("./") && !PINNED_ACTION_RE.test(entry.ref)) {
          unpinned.push(`${file}:${entry.line} -> ${entry.ref}`)
        }
      }
    }
    expect(unpinned).toEqual([])
  })

  it("disables persist-credentials or enforces read-only permissions on every checkout", () => {
    const files = listWorkflowFiles()
    expect(files.length).toBeGreaterThan(0)

    const violations: Array<string> = []
    for (const file of files) {
      const content = readFileSync(join(WORKFLOWS_DIR, file), "utf8")
      const parsed = parseWorkflow(content)
      for (const job of parsed.jobs) {
        const effectivePermissions =
          job.permissions !== "unspecified" ? job.permissions : parsed.topPermissions
        for (const checkout of job.checkouts) {
          if (!checkout.persistCredentialsFalse && effectivePermissions !== "read-only") {
            violations.push(`${file}:${checkout.line} (${job.name})`)
          }
        }
      }
    }
    expect(violations).toEqual([])
  })

  it("never checks out PR head with write permissions in pull_request_target workflows", () => {
    const files = listWorkflowFiles()
    expect(files.length).toBeGreaterThan(0)

    const violations: Array<string> = []
    for (const file of files) {
      violations.push(...findWorkflowViolations(file, readFileSync(join(WORKFLOWS_DIR, file), "utf8")))
    }
    expect(violations).toEqual([])
  })

  it("rejects unpinned actions, unsafe checkout credentials, and unsafe pull_request_target checkouts", () => {
    const unpinnedSample = [
      "name: Bad Unpinned",
      "on: push",
      "permissions:",
      "  contents: read",
      "jobs:",
      "  test:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - uses: oven-sh/setup-bun@v2"
    ].join("\n")
    expect(findWorkflowViolations("sample.yml", unpinnedSample)).toEqual([
      'sample.yml:9 uses unpinned action "oven-sh/setup-bun@v2"'
    ])

    const unsafeCheckoutSample = [
      "name: Bad Checkout",
      "on: push",
      "permissions:",
      "  contents: write",
      "jobs:",
      "  test:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1"
    ].join("\n")
    expect(findWorkflowViolations("sample.yml", unsafeCheckoutSample)).toEqual([
      'sample.yml:9 job "test" runs actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 without persist-credentials: false or read-only permissions'
    ])

    const unsafePrTargetSample = [
      "name: Bad PR Target",
      "on:",
      "  pull_request_target:",
      "    types: [opened]",
      "permissions:",
      "  contents: write",
      "jobs:",
      "  test:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
      "        with:",
      "          persist-credentials: false",
      "          ref: ${{ github.event.pull_request.head.sha }}"
    ].join("\n")
    expect(findWorkflowViolations("sample.yml", unsafePrTargetSample)).toEqual([
      'sample.yml:11 pull_request_target job "test" checks out PR head (${{ github.event.pull_request.head.sha }}) without read-only permissions'
    ])
  })
})
