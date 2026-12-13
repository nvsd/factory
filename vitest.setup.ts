/* oxlint-disable factory/no-node-globals-in-runtime, factory/no-optional-env, effecttsgo/process-env, effecttsgo/node-builtin-import -- Vitest setup runs in Node to strip inherited git/provider env vars and normalize Windows short temp paths */
import { Array, String } from "effect"
import { realpathSync } from "node:fs"

if (process.platform === "win32") {
  for (const key of ["TEMP", "TMP"] as const) {
    const value = process.env[key]
    if (value) {
      try {
        process.env[key] = realpathSync.native(value)
      } catch {
        // Keep original temp path if canonicalization fails.
      }
    }
  }
}

const GIT_REPO_ENV_VARS = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_PREFIX",
  "GIT_SUPER_PREFIX"
] as const

const PROVIDER_KEY_PREFIXES = ["OPENAI_", "ANTHROPIC_", "CLAUDE_", "CODEX_", "GEMINI_", "STRIPE_"] as const

const PROVIDER_EXACT_KEYS = new Set(["GOOGLE_API_KEY", "CLOUDFLARE_API_TOKEN"])

for (const key of GIT_REPO_ENV_VARS) {
  delete process.env[key]
}

if (process.env.FACTORY_TEST_KEEP_PROVIDER_ENV !== "1") {
  // oxlint-disable-next-line effecttsgo/prefer-effect-record -- NodeJS.ProcessEnv lacks a symbol index signature required by Record.keys
  for (const key of Object.keys(process.env)) {
    if (
      PROVIDER_EXACT_KEYS.has(key) ||
      Array.some(PROVIDER_KEY_PREFIXES, (prefix) => String.startsWith(key, prefix))
    ) {
      delete process.env[key]
    }
  }
}
