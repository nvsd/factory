import { spawnSync } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { expect, it } from "vitest"

const repoRoot = resolve(import.meta.dirname, "..", "..")
const pluginPath = resolve(import.meta.dirname, "index.ts")
const oxlintBin = resolve(repoRoot, "node_modules", ".bin", "oxlint")

async function runRule(ruleName: string, filename: string, source: string) {
  const dir = await mkdtemp(join(tmpdir(), "factory-oxlint-"))
  try {
    const configPath = join(dir, ".oxlintrc.json")
    const filePath = join(dir, filename)
    await writeFile(
      configPath,
      JSON.stringify({
        jsPlugins: [pluginPath],
        rules: { [ruleName]: "error" }
      })
    )
    await writeFile(filePath, source)
    const run = spawnSync(oxlintBin, ["--config", configPath, filePath], {
      cwd: repoRoot,
      encoding: "utf8"
    })
    return {
      exitCode: run.status,
      output: `${run.stdout}${run.stderr}`
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

it("no-real-time-wait-in-tests catches Bun.sleep and formatted Promise setTimeout", async () => {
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

it("no-mock-soup-in-tests catches Bun mock.module, vi.mock and Layer.mock", async () => {
  const bunMock = await runRule(
    "factory/no-mock-soup-in-tests",
    "sample.test.ts",
    'import { mock } from "bun:test"\nmock.module("./db", () => ({}))\n'
  )
  expect(bunMock.exitCode).not.toBe(0)
  expect(bunMock.output).toContain("factory(no-mock-soup-in-tests)")

  const vitestMock = await runRule(
    "factory/no-mock-soup-in-tests",
    "sample.test.ts",
    'import { vi } from "vitest"\nvi.mock("./db", () => ({}))\n'
  )
  expect(vitestMock.exitCode).not.toBe(0)
  expect(vitestMock.output).toContain("factory(no-mock-soup-in-tests)")

  const layerMock = await runRule(
    "factory/no-mock-soup-in-tests",
    "sample.test.ts",
    "Layer.mock(Service, {})\n"
  )
  expect(layerMock.exitCode).not.toBe(0)
  expect(layerMock.output).toContain("factory(no-mock-soup-in-tests)")
})

it("require-suppression-reason and no-unreasoned-state-sync work together", async () => {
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

it("no-effect-run-in-modules catches Effect.runPromise and ManagedRuntime.make", async () => {
  const inService = await runRule(
    "factory/no-effect-run-in-modules",
    "service.ts",
    "export const go = () => Effect.runPromise(Effect.succeed(1))\n"
  )
  expect(inService.exitCode).not.toBe(0)
  expect(inService.output).toContain("factory(no-effect-run-in-modules)")

  const inTest = await runRule(
    "factory/no-effect-run-in-modules",
    "service.test.ts",
    "const rt = ManagedRuntime.make(Layer.empty)\n"
  )
  expect(inTest.exitCode).not.toBe(0)
  expect(inTest.output).toContain("@effect/vitest")

  const clean = await runRule(
    "factory/no-effect-run-in-modules",
    "service.ts",
    "export const go = Effect.succeed(1)\n"
  )
  expect(clean.exitCode).toBe(0)
})

it("no-manual-tag-comparison catches ._tag === and switch (x._tag)", async () => {
  const eqCheck = await runRule(
    "factory/no-manual-tag-comparison",
    "handler.ts",
    'export const isNotFound = (err: { _tag: string }) => err._tag === "NotFoundError"\n'
  )
  expect(eqCheck.exitCode).not.toBe(0)
  expect(eqCheck.output).toContain("factory(no-manual-tag-comparison)")

  const swCheck = await runRule(
    "factory/no-manual-tag-comparison",
    "handler.ts",
    'export const label = (err: { _tag: string }) => { switch (err._tag) { default: return "" } }\n'
  )
  expect(swCheck.exitCode).not.toBe(0)
  expect(swCheck.output).toContain("factory(no-manual-tag-comparison)")
})

it("no-node-globals-in-runtime catches Buffer and process access", async () => {
  const buf = await runRule(
    "factory/no-node-globals-in-runtime",
    "codec.ts",
    'export const b64 = (s: string) => Buffer.from(s).toString("base64")\n'
  )
  expect(buf.exitCode).not.toBe(0)
  expect(buf.output).toContain("factory(no-node-globals-in-runtime)")

  const proc = await runRule(
    "factory/no-node-globals-in-runtime",
    "config.ts",
    "export const key = process.env.API_KEY\n"
  )
  expect(proc.exitCode).not.toBe(0)
  expect(proc.output).toContain("factory(no-node-globals-in-runtime)")

  const clean = await runRule(
    "factory/no-node-globals-in-runtime",
    "codec.ts",
    "export const enc = (s: string) => new TextEncoder().encode(s)\n"
  )
  expect(clean.exitCode).toBe(0)
})

it("anti-slop-effect rules catch manual error tags, tagged construction, service constructors, and chained ternaries", async () => {
  const errTag = await runRule(
    "factory/no-manual-effect-error-tag",
    "handler.ts",
    'Effect.catchAll(eff, (e: { _tag: string }) => e._tag === "NotFound" ? Effect.void : Effect.fail(e))\n'
  )
  expect(errTag.exitCode).not.toBe(0)
  expect(errTag.output).toContain("factory(no-manual-effect-error-tag)")

  const manualObj = await runRule(
    "factory/no-manual-tagged-construction",
    "handler.ts",
    'export const e = { _tag: "NotFoundError", id: "1" }\n'
  )
  expect(manualObj.exitCode).not.toBe(0)
  expect(manualObj.output).toContain("factory(no-manual-tagged-construction)")

  const matchPatternOk = await runRule(
    "factory/no-manual-tagged-construction",
    "handler.ts",
    'export const m = Match.when({ _tag: "Ok" }, () => 1)\n'
  )
  expect(matchPatternOk.exitCode).toBe(0)

  const svcCtor = await runRule(
    "factory/no-service-constructor-imports",
    "handler.ts",
    'import { makeBillingService } from "./billing.ts"\nexport const s = makeBillingService\n'
  )
  expect(svcCtor.exitCode).not.toBe(0)
  expect(svcCtor.output).toContain("factory(no-service-constructor-imports)")

  const chainedTernary = await runRule(
    "factory/prefer-effect-match",
    "handler.ts",
    'export const label = (s: string) => s === "a" ? 1 : s === "b" ? 2 : 3\n'
  )
  expect(chainedTernary.exitCode).not.toBe(0)
  expect(chainedTernary.output).toContain("factory(prefer-effect-match)")
})

it("no-optional-env catches optional Config, env fallbacks, env guards, and optional WorkerEnv fields", async () => {
  const cfgDefault = await runRule(
    "factory/no-optional-env",
    "config.ts",
    'import { Config } from "effect"\nexport const p = Config.withDefault(Config.Port("PORT"), 3000)\n'
  )
  expect(cfgDefault.exitCode).not.toBe(0)
  expect(cfgDefault.output).toContain("factory(no-optional-env)")

  const fallback = await runRule(
    "factory/no-optional-env",
    "config.ts",
    'export const url = process.env.API_URL ?? "http://localhost:3000"\n'
  )
  expect(fallback.exitCode).not.toBe(0)
  expect(fallback.output).toContain("factory(no-optional-env)")

  const guard = await runRule(
    "factory/no-optional-env",
    "config.ts",
    "if (process.env.SENTRY_DSN) { console.log(1) }\n"
  )
  expect(guard.exitCode).not.toBe(0)
  expect(guard.output).toContain("factory(no-optional-env)")

  const workerEnv = await runRule(
    "factory/no-optional-env",
    "worker.ts",
    "export interface WorkerEnv { readonly SENTRY_DSN?: string }\n"
  )
  expect(workerEnv.exitCode).not.toBe(0)
  expect(workerEnv.output).toContain("factory(no-optional-env)")

  const clean = await runRule(
    "factory/no-optional-env",
    "config.ts",
    'import { Config } from "effect"\nexport interface WorkerEnv { readonly SENTRY_DSN: string }\nexport const z = Config.NonEmptyString("CLOUDFLARE_ZONE_ID")\n'
  )
  expect(clean.exitCode).toBe(0)
})

it("no-handwritten-domain-types catches hand-written data types/interfaces while allowing Schema-derived, Drizzle-derived, Props, and capability handles", async () => {
  const badType = await runRule(
    "factory/no-handwritten-domain-types",
    "domain.ts",
    "export type UserPayload = { readonly id: string; readonly email: string }\n"
  )
  expect(badType.exitCode).not.toBe(0)
  expect(badType.output).toContain("factory(no-handwritten-domain-types)")

  const badInterface = await runRule(
    "factory/no-handwritten-domain-types",
    "domain.ts",
    "export interface TicketInput { readonly title: string; readonly priority: string }\n"
  )
  expect(badInterface.exitCode).not.toBe(0)
  expect(badInterface.output).toContain("factory(no-handwritten-domain-types)")

  const derivedSchema = await runRule(
    "factory/no-handwritten-domain-types",
    "domain.ts",
    'import { Schema } from "effect"\nexport const User = Schema.Struct({ id: Schema.String })\nexport type User = typeof User.Type\n'
  )
  expect(derivedSchema.exitCode).toBe(0)

  const capabilityHandle = await runRule(
    "factory/no-handwritten-domain-types",
    "socket.ts",
    "export type SocketHandle = { readonly id: string; readonly send: (msg: string) => void }\n"
  )
  expect(capabilityHandle.exitCode).toBe(0)

  const reactProps = await runRule(
    "factory/no-handwritten-domain-types",
    "Button.tsx",
    "export type ButtonProps = { readonly label: string; readonly disabled: boolean }\n"
  )
  expect(reactProps.exitCode).toBe(0)
})
