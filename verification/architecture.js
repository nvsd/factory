import { dirname, join } from "node:path"

const locks = /(^|\/)(bun\.lockb?|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|npm-shrinkwrap\.json)$/
const trusted = /(^|\/)(server|storage|infra|adapters|domain)(\/|$)|^(node:|bun:|cloudflare:|alchemy\b)/
const client = /(^|\/)(client|web|mobile|contract)(\/|\.)/
export function inspect(path, code) {
  if (locks.test(path) && path !== "bun.lock") throw Error("Unexpected lockfile " + path)
  if (!/\.[cm]?[jt]sx?$/.test(path)) return
  const parser = new Bun.Transpiler({ loader: path.endsWith("x") ? "tsx" : "ts" })
  for (const { path: specifier } of parser.scanImports(code)) {
    const target = specifier.startsWith(".") ? join(dirname(path), specifier) : specifier
    if (target.split("/").includes(".do_not_use") ||
        (client.test(path) && trusted.test(target)))
      throw Error(path + " cannot import " + specifier)
  }
  if (client.test(path) && /\b(process\.env|Bun\.env|Deno\.env)\b/.test(code))
    throw Error("Server environment in " + path)
}

if (import.meta.main) {
  const paths = Bun.spawnSync(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard",
    "--", ".", ":(exclude).do_not_use/**"])
  if (paths.exitCode) throw Error(paths.stderr.toString())
  for (const path of paths.stdout.toString().split("\0").filter(Boolean)) {
    if (!locks.test(path) && !/\.[cm]?[jt]sx?$/.test(path)) continue
    inspect(path, locks.test(path) ? "" : await Bun.file(path).text())
  }
  const { scripts } = await Bun.file("package.json").json()
  const seen = new Set()
  function offline(name) {
    if (seen.has(name)) return
    seen.add(name)
    const command = scripts[name]
    if (!command || /\b(deploy|publish|destroy|--hosted|--remote)\b/.test(command))
      throw Error("Check offline script " + name)
    for (const [, child] of command.matchAll(/bun run ([\w:-]+)/g)) offline(child)
  }
  offline("verify")
}
