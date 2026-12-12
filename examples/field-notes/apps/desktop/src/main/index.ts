import { initDesktopTelemetry } from "@field-notes/observability/desktop"
import { Effect } from "effect"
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
  saveToken: (account, token) => {
    // Load native keyring lazily off the main startup path so missing OS keyrings cannot crash boot.
    void import("@napi-rs/keyring").then(({ Entry }) => {
      new Entry("field-notes", account).setPassword(token)
    })
  }
}

if (process.env.SENTRY_DSN) {
  initDesktopTelemetry(process.env.SENTRY_DSN, app.isPackaged ? "production" : "development")
}

ipcMain.handle("field-notes:ipc", (event, rawPayload: unknown) =>
  Effect.runPromise(handleDesktopIpc(event.senderFrame?.url ?? "", rawPayload, storeAdapter))
)

void app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: join(import.meta.dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(import.meta.dirname, "../renderer/index.html"))
  }
})
