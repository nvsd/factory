import { Schema } from "effect"
import { readdir, readFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { expect, it } from "vitest"

const ROOT = resolve(import.meta.dirname, "..")
const BUDGET_PATH = join(ROOT, "scripts", "agent-context-budget.json")

const BudgetSchema = Schema.fromJsonString(
  Schema.Struct({
    agentsMdBytes: Schema.Finite,
    skillsTotalBytes: Schema.Finite
  })
)
const decodeBudget = Schema.decodeSync(BudgetSchema)

it("agent-context-budget.json matches the measured sizes of AGENTS.md and skill definitions", async () => {
  const budget = decodeBudget(await readFile(BUDGET_PATH, "utf8"))

  const agentsMdBytes = (await readFile(join(ROOT, "AGENTS.md"))).byteLength
  const skillsDir = join(ROOT, ".agents", "skills")
  const entries = (await readdir(skillsDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))

  let skillsTotalBytes = 0
  for (const entry of entries) {
    skillsTotalBytes += (await readFile(join(skillsDir, entry.name, "SKILL.md"))).byteLength
  }

  expect({ agentsMdBytes, skillsTotalBytes }).toEqual(budget)
})
