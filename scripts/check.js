import catalog from "../profiles.json"
import { compare } from "./plan.js"
import { dirname, resolve } from "node:path"

for (const [key, entry] of Object.entries(catalog)) {
  if (!entry.title || !entry.choice || !entry.proof || !Array.isArray(entry.packages))
    throw Error("Incomplete profile " + key)
  compare(key, catalog)
}
const docs = ["SETUP.md","README.md","AGENTS.md","CLAUDE.md","PRINCIPLES.md","STACK.md","PRODUCT.md","UX.md",
  "ENGINEERING.md","BUSINESS.md","ROADMAP.md","HANDOFF.md","VERIFICATION.md","example/GUIDE.md"]
const agentContextBudget = 8192
for (const path of docs) {
  const body = await Bun.file(path).text()
  if (!body.trim()) throw Error("Empty document " + path)
  for (const [, link] of body.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(https?:|#)/.test(link)) continue
    if (!await Bun.file(resolve(dirname(path), link.split("#")[0])).exists())
      throw Error(path + " links to missing file " + link)
  }
}
if ((await Bun.file("CLAUDE.md").text()).trim() !== "@AGENTS.md")
  throw Error("CLAUDE.md must point to @AGENTS.md")
const contextBytes = Buffer.byteLength(await Bun.file("AGENTS.md").text()) +
  Buffer.byteLength(await Bun.file("PRINCIPLES.md").text())
if (contextBytes > agentContextBudget)
  throw Error(`Agent context (${contextBytes} B) exceeds ${agentContextBudget} B budget; cut prose before raising it`)
console.log(`Verified ${docs.length} documents, ${Object.keys(catalog).length} profiles and ${contextBytes}/${agentContextBudget} B agent context.`)
