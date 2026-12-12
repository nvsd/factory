export function plan(name, selection, catalog) {
  if (!name?.trim() || /[\r\n]/.test(name)) throw Error("Provide a single-line --name")
  const keys = [...new Set(selection.split(",").map(s => s.trim()))]
  const lines = ["# " + name.trim(), "", "## First demo", "",
    "- Person and current workaround —",
    "- Trigger, action and visible result —",
    "- What would disprove the idea —",
    "- First failure and recovery —",
    "- Data owner, audience and retention —",
    "- Payer, cost per success and hard limit —",
    "- Explicitly deferred —", "", "## Candidate libraries", "",
    "Check existing equivalents, licenses, runtime support and cost before installing."]
  for (const key of keys) {
    if (!Object.hasOwn(catalog, key)) throw Error("Unknown profile: " + key + ". Run bun run profiles.")
    const {title, choice, packages, proof} = catalog[key]
    lines.push("", "### " + title, "", choice)
    if (packages.length) lines.push("", "Evaluate " + packages.map(p => "`" + p + "`").join(", ") + ".")
    lines.push("", "**Proof** " + proof)
  }
  lines.push("", "## Evidence", "", "Record the test, observed outcome, remaining uncertainty and next decision.", "")
  return lines.join("\n")
}
