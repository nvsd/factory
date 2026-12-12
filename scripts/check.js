import catalog from "../profiles.json"
import { compare } from "./plan.js"
import { dirname, resolve } from "node:path"

for (const [key, entry] of Object.entries(catalog)) {
  if (!entry.title || !entry.choice || !entry.proof || !Array.isArray(entry.packages))
    throw Error("Incomplete profile " + key)
  compare(key, catalog)
}
const docs = ["SETUP.md","README.md","AGENTS.md","PRINCIPLES.md","STACK.md","PRODUCT.md","UX.md",
  "ENGINEERING.md","BUSINESS.md","ROADMAP.md","HANDOFF.md","VERIFICATION.md","example/GUIDE.md"]
for (const path of docs) {
  const body = await Bun.file(path).text()
  if (!body.trim()) throw Error("Empty document " + path)
  for (const [, link] of body.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(https?:|#)/.test(link)) continue
    if (!await Bun.file(resolve(dirname(path), link.split("#")[0])).exists())
      throw Error(path + " links to missing file " + link)
  }
}
console.log("Verified " + docs.length + " documents and " + Object.keys(catalog).length + " profiles.")
