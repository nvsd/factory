import catalog from "../profiles.json"
import { compare } from "./plan.js"

for (const [key, entry] of Object.entries(catalog)) {
  if (!entry.title || !entry.choice || !entry.proof || !Array.isArray(entry.packages))
    throw Error("Incomplete profile " + key)
  compare(key, catalog)
}
console.log("Checked", Object.keys(catalog).length, "profiles")
