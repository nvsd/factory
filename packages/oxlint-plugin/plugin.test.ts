import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const repoRoot = resolve(import.meta.dir, "..", "..")
const pluginPath = resolve(import.meta.dir, "index.ts")
const oxlintBin = resolve(repoRoot, "node_modules", ".bin", "oxlint")

async function runRule(ruleName: string, filename: string, source: string) {
  const dir = await mkdtemp(join(tmpdir(), "factory-oxlint-"))
  try {
    const configPath = join(dir, ".oxlintrc.json")
    const filePath = join(dir, filename)
    await Bun.write(
      configPath,
      JSON.stringify({
        jsPlugins: [pluginPath],
        rules: { [ruleName]: "error" }
      })
    )
    await Bun.write(filePath, source)
    const run = Bun.spawnSync([oxlintBin, "--config", configPath, filePath], { cwd: repoRoot })
    return {
      exitCode: run.exitCode,
      output: run.stdout.toString() + run.stderr.toString()
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test("no-real-time-wait-in-tests catches Bun.sleep and formatted Promise setTimeout", async () => {
  const bunSleep = await runRule(
    "factory/no-real-time-wait-in-tests",
    "sample.test.ts",
    "await Bun.sleep(100)\n"
  )
  expect(bunSleep.exitCode).not.toBe(0)
  expect(bunSleep.output).toContain("factory(no-real-time-wait-in-tests)")

  const formattedPromise = await runRule(
    "factory/no-real-time-wait-in-tests",
    "sample.test.ts",
    "await new Promise((resolve) => setTimeout(resolve, 100))\n"
  )
  expect(formattedPromise.exitCode).not.toBe(0)
  expect(formattedPromise.output).toContain("factory(no-real-time-wait-in-tests)")

  const clean = await runRule("factory/no-real-time-wait-in-tests", "sample.test.ts", "const x = 1\n")
  expect(clean.exitCode).toBe(0)
})

test("no-mock-soup-in-tests catches Bun mock.module and Layer.mock", async () => {
  const bunMock = await runRule(
    "factory/no-mock-soup-in-tests",
    "sample.test.ts",
    'import { mock } from "bun:test"\nmock.module("./db", () => ({}))\n'
  )
  expect(bunMock.exitCode).not.toBe(0)
  expect(bunMock.output).toContain("factory(no-mock-soup-in-tests)")

  const layerMock = await runRule(
    "factory/no-mock-soup-in-tests",
    "sample.test.ts",
    "Layer.mock(Service, {})\n"
  )
  expect(layerMock.exitCode).not.toBe(0)
  expect(layerMock.output).toContain("factory(no-mock-soup-in-tests)")
})

test("require-suppression-reason and no-unreasoned-state-sync work together", async () => {
  const bareEffect = await runRule(
    "factory/no-unreasoned-state-sync",
    "View.tsx",
    'import { useEffect } from "react"\nexport function View() { useEffect(() => {}, []); return null }\n'
  )
  expect(bareEffect.exitCode).not.toBe(0)
  expect(bareEffect.output).toContain("factory(no-unreasoned-state-sync)")

  const bareDisable = await runRule(
    "factory/require-suppression-reason",
    "View.tsx",
    "// oxlint-disable-next-line factory/no-unreasoned-state-sync\nconst x = 1\n"
  )
  expect(bareDisable.exitCode).not.toBe(0)
  expect(bareDisable.output).toContain("factory(require-suppression-reason)")

  const reasonedDisable = await runRule(
    "factory/require-suppression-reason",
    "View.tsx",
    "// oxlint-disable-next-line factory/no-unreasoned-state-sync -- subscribes to window resize\nconst x = 1\n"
  )
  expect(reasonedDisable.exitCode).toBe(0)
})
