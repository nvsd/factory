import { configDefaults, defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, "examples/**"],
    testTimeout: 15_000
  }
})
