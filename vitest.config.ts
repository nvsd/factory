import { configDefaults, defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    // oxlint-disable-next-line effecttsgo/process-env -- Vitest config reads CI to control test.only allowance
    allowOnly: !process.env.CI,
    exclude: [...configDefaults.exclude, "examples/**"],
    retry: 0,
    setupFiles: ["./vitest.setup.ts"],
    testTimeout: 15_000
  }
})
