import { parseArgs } from "node:util"
import { writeFile } from "node:fs/promises"
import catalog from "../profiles.json"
import { plan } from "./plan.js"

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: { name: { type: "string" }, profile: { type: "string" }, list: { type: "boolean" } },
})
if (values.list) {
  for (const [key, entry] of Object.entries(catalog)) console.log(key.padEnd(12), entry.title)
} else {
  try {
    const brief = plan(values.name, values.profile ?? "existing", catalog)
    // Exclusive creation protects an existing brief even when two agents start together.
    await writeFile("PROJECT.md", brief, { flag: "wx" })
    console.log("Created PROJECT.md. Fill in the first demo before adding dependencies.")
  } catch (error) {
    console.error(error.code === "EEXIST" ? "PROJECT.md already exists. Review it in place." : error.message)
    process.exitCode = 1
  }
}
