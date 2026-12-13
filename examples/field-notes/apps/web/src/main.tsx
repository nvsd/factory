import { initWebTelemetry } from "@field-notes/observability/web"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App.tsx"
import "./styles.css"

function requireViteEnv(name: string, value: string | undefined): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Missing required Vite environment variable: ${name}`)
  }
  return value
}

initWebTelemetry({
  sentryDsn: requireViteEnv("VITE_SENTRY_DSN", import.meta.env.VITE_SENTRY_DSN),
  posthogKey: requireViteEnv("VITE_POSTHOG_KEY", import.meta.env.VITE_POSTHOG_KEY),
  posthogHost: requireViteEnv("VITE_POSTHOG_HOST", import.meta.env.VITE_POSTHOG_HOST),
  environment: requireViteEnv("MODE", import.meta.env.MODE)
})

const container = document.getElementById("root")
if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
}
