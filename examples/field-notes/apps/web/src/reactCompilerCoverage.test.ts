import { transformAsync } from "@babel/core"
import babelPluginReactCompiler, { type Logger, type LoggerEvent } from "babel-plugin-react-compiler"
import { readdir, readFile } from "node:fs/promises"
import { join, relative, resolve } from "node:path"
import { expect, it } from "vitest"

const WEB_SRC_DIR = resolve(import.meta.dirname)

async function collectSourceFiles(dir: string): Promise<Array<string>> {
  const entries = (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))
  const files: Array<string> = []
  for (const entry of entries) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...(await collectSourceFiles(fullPath)))
      continue
    }
    if (
      /\.tsx?$/.test(entry.name) &&
      !entry.name.endsWith(".d.ts") &&
      !/\.(test|spec)\.tsx?$/.test(entry.name)
    ) {
      files.push(fullPath)
    }
  }
  return files
}

function formatBailout(event: LoggerEvent): string | undefined {
  switch (event.kind) {
    case "CompileError":
    case "CompileDiagnostic":
      return `${event.kind}: ${event.detail.reason}`
    case "CompileSkip":
      return `${event.kind}: ${event.reason}`
    case "PipelineError":
      return `${event.kind}: ${event.data}`
    default:
      return undefined
  }
}

it("compiles every apps/web/src source file without React Compiler bailout diagnostics", async () => {
  const files = await collectSourceFiles(WEB_SRC_DIR)
  expect(files.length).toBeGreaterThan(0)

  const bailouts: Array<string> = []
  let compiledCount = 0

  for (const file of files) {
    const code = await readFile(file, "utf8")
    const events: Array<LoggerEvent> = []
    const logger: Logger = {
      logEvent(_filename, event) {
        events.push(event)
      }
    }

    await transformAsync(code, {
      filename: file,
      babelrc: false,
      configFile: false,
      parserOpts: {
        sourceType: "module",
        plugins: file.endsWith(".tsx") ? ["typescript", "jsx"] : ["typescript"]
      },
      plugins: [[babelPluginReactCompiler, { logger }]]
    })

    for (const event of events) {
      if (event.kind === "CompileSuccess") compiledCount++
      const issue = formatBailout(event)
      if (issue !== undefined) {
        bailouts.push(`${relative(WEB_SRC_DIR, file)}: ${issue}`)
      }
    }
  }

  expect(compiledCount).toBeGreaterThan(0)
  expect(bailouts).toEqual([])
})
