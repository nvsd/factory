import { defineConfig } from "electron-vite"

export default defineConfig({
  main: {
    build: {
      outDir: "out/main",
      rollupOptions: {
        external: ["@napi-rs/keyring", "electron-store", "electron-updater", "@sentry/electron"]
      }
    }
  },
  preload: {
    build: {
      outDir: "out/preload"
    }
  },
  renderer: {
    build: {
      outDir: "out/renderer"
    }
  }
})
