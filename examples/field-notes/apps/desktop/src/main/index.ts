import { initDesktopTelemetry } from "@field-notes/observability/desktop"
import { Config, Effect, type Schema } from "effect"
import { app, BrowserWindow, ipcMain } from "electron"
import Store from "electron-store"
import { join } from "node:path"
import { type DesktopPrefsStore, type DesktopTheme, handleDesktopIpc } from "./ipc.ts"

const prefs = new Store<{ theme: DesktopTheme }>({
  defaults: { theme: "system" }
})

const storeAdapter: DesktopPrefsStore = {
  getTheme: () => prefs.get("theme"),
  setTheme: (theme) => prefs.set("theme", theme),
  saveToken: async (account, token) => {
    // Load native keyring lazily off the main startup path so missing OS keyrings cannot crash boot.
    const { Entry } = await import("@napi-rs/keyring")
    new Entry("field-notes", account).setPassword(token)
  }
}

const sentryDsn = Effect.runSync(Config.NonEmptyString("SENTRY_DSN"))
initDesktopTelemetry(sentryDsn, app.isPackaged ? "production" : "development")

ipcMain.handle("field-notes:ipc", (event, rawPayload: Schema.Json) =>
  Effect.runPromise(handleDesktopIpc(event.senderFrame?.url ?? "", rawPayload, storeAdapter))
)

void app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: join(import.meta.dirname, "../preload/index.mjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  if (app.isPackaged) {
    void win.loadFile(join(import.meta.dirname, "../renderer/index.html"))
  } else {
    const rendererUrl = Effect.runSync(Config.NonEmptyString("ELECTRON_RENDERER_URL"))
    void win.loadURL(rendererUrl)
  }
})
