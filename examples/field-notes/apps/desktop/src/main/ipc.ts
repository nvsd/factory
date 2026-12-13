import { decodeDesktopIpcRequest, type DesktopIpcResponse } from "@field-notes/contracts"
import { Effect, type Schema } from "effect"

export type DesktopTheme = "system" | "light" | "dark"

export interface DesktopPrefsStore {
  readonly getTheme: () => DesktopTheme
  readonly setTheme: (theme: DesktopTheme) => void
  readonly saveToken: (account: string, token: string) => Promise<void>
}

const TRUSTED_ORIGINS = new Set(["http://localhost:5173", "http://127.0.0.1:5173"])

export function isTrustedSenderUrl(url: string): boolean {
  if (url.startsWith("file://")) return true
  try {
    return TRUSTED_ORIGINS.has(new URL(url).origin)
  } catch {
    return false
  }
}

export const handleDesktopIpc = Effect.fn("Desktop.handleIpc")(function* (
  senderUrl: string,
  rawPayload: Schema.Json,
  store: DesktopPrefsStore
): Effect.fn.Return<DesktopIpcResponse> {
  if (!isTrustedSenderUrl(senderUrl)) {
    return { ok: false, reason: "Untrusted IPC sender origin" }
  }

  const decoded = yield* decodeDesktopIpcRequest(rawPayload).pipe(Effect.orElseSucceed(() => undefined))
  if (!decoded) {
    return { ok: false, reason: "Invalid IPC payload" }
  }

  switch (decoded.channel) {
    case "desktop:get-prefs":
      return { ok: true, theme: store.getTheme() }
    case "desktop:set-theme":
      store.setTheme(decoded.theme)
      return { ok: true, theme: decoded.theme }
    case "desktop:save-token": {
      const saved = yield* Effect.tryPromise({
        try: () => store.saveToken(decoded.account, decoded.token),
        catch: (cause) => (cause instanceof Error ? cause.message : "Keyring write failed")
      }).pipe(
        Effect.as<DesktopIpcResponse>({ ok: true, stored: true }),
        Effect.catch((reason) => Effect.succeed<DesktopIpcResponse>({ ok: false, reason }))
      )
      return saved
    }
  }
})
