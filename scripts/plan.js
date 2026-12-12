export function brief(name) {
  if (!name?.trim() || /[\r\n]/.test(name)) throw Error("Provide a single-line --name")
  return [
    "# " + name.trim(), "",
    "## Experience", "",
    "Who needs this? What should feel easier?", "",
    "## Outcomes", "",
    "What can they accomplish? Separate confirmed needs from assumptions.", "",
    "## First demo", "",
    "Describe one complete workflow and what makes it distinctive.", ""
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
