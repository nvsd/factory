import { parseArgs } from "node:util"
import { writeFile } from "node:fs/promises"
import catalog from "../profiles.json"
import { brief, compare } from "./plan.js"

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: { name: { type: "string" }, profile: { type: "string" }, list: { type: "boolean" } },
})
if (values.list) {
  if (values.profile !== undefined) console.log(compare(values.profile, catalog))
  else for (const [key, entry] of Object.entries(catalog)) console.log(key.padEnd(12), entry.title)
} else {
  try {
    if (values.profile !== undefined) throw Error("Start with --name only. Compare libraries later with bun run profiles --profile web,api.")
    const document = brief(values.name)
    // Exclusive creation protects an existing brief even when two agents start together.
    await writeFile("PROJECT.md", document, { flag: "wx" })
    console.log("Created PROJECT.md. Describe the first useful experience in your brief.")
  } catch (error) {
    console.error(error.code === "EEXIST" ? "PROJECT.md already exists. Review it in place." : error.message)
    process.exitCode = 1
  }
}
