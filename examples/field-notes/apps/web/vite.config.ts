import babel from "@rolldown/plugin-babel"
import tailwindcss from "@tailwindcss/vite"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [tailwindcss(), react(), babel({ presets: [reactCompilerPreset()] })],
  build: {
    outDir: "dist",
    sourcemap: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "editor", test: /node_modules[\\/]@tiptap|prosemirror/u },
            { name: "telemetry", test: /node_modules[\\/](?:@sentry|posthog-js)/u },
            { name: "tanstack", test: /node_modules[\\/]@tanstack/u },
            { name: "effect-ui", test: /node_modules[\\/](?:effect|@base-ui|lucide-react)/u }
          ]
        }
      }
    }
  }
})
