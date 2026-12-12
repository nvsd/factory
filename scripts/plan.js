export function brief(name) {
  if (!name?.trim() || /[\r\n]/.test(name)) throw Error("Provide a single-line --name")
  return [
    "# " + name.trim(), "",
    "## Product rules", "",
    "Start from first principles. Use references only for user outcomes and features.",
    "Treat prior behavior as evidence. Decide scope independently.", "",
    "## Ideal experience", "",
    "- Person and current workaround —",
    "- Trigger, action and visible result —",
    "- Audience and privacy expectations —", "",
    "## Outcomes", "",
    "- Observable improvement and measure —",
    "- What would disprove the idea —",
    "- Confirmed needs and open assumptions —", "",
    "## First demo", "",
    "- One complete workflow —",
    "- Distinctive feature —",
    "- First failure and recovery —",
    "- Feature IDs from FEATURES.md —",
    "- Explicit non-goals —", "",
    "## Sustainability", "",
    "- Payer, cost per success and hard limit —", ""
  ].join("\n")
}

export function compare(selection, catalog) {
  const lines = []
  const keys = [...new Set(selection.split(",").map(s => s.trim()))]
  for (const key of keys) {
    if (!Object.hasOwn(catalog, key)) throw Error("Unknown profile: " + key + ". Run bun run profiles.")
    const {title, choice, packages, proof} = catalog[key]
    lines.push("", "### " + title, "", choice)
    if (packages.length) lines.push("", "Evaluate " + packages.map(p => "`" + p + "`").join(", ") + ".")
    lines.push("", "**Proof** " + proof)
  }
  return lines.join("\n").trim()
}
