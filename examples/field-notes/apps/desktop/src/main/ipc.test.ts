import { expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { type DesktopPrefsStore, type DesktopTheme, handleDesktopIpc } from "./ipc.ts"

function makeMemoryPrefsStore(): {
  readonly store: DesktopPrefsStore
  readonly tokens: Map<string, string>
} {
  let theme: DesktopTheme = "system"
  const tokens = new Map<string, string>()
  return {
    tokens,
    store: {
      getTheme: () => theme,
      setTheme: (next) => {
        theme = next
      },
      saveToken: (account, token) => {
        tokens.set(account, token)
      }
    }
  }
}

it.effect("rejects untrusted sender origins and malformed payloads before mutating desktop state", () =>
  Effect.gen(function* () {
    const { store, tokens } = makeMemoryPrefsStore()

    const untrusted = yield* handleDesktopIpc(
      "https://evil.example/phish",
      { channel: "desktop:save-token", account: "alice", token: "secret" },
      store
    )
    expect(untrusted).toEqual({ ok: false, reason: "Untrusted IPC sender origin" })
    expect(tokens.size).toBe(0)

    const malformed = yield* handleDesktopIpc(
      "http://localhost:5173/notes",
      { channel: "desktop:set-theme", theme: "neon-purple" },
      store
    )
    expect(malformed).toEqual({ ok: false, reason: "Invalid IPC payload" })
    expect(store.getTheme()).toBe("system")

    const validTheme = yield* handleDesktopIpc(
      "http://localhost:5173/notes",
      { channel: "desktop:set-theme", theme: "dark" },
      store
    )
    expect(validTheme).toEqual({ ok: true, theme: "dark" })

    const validToken = yield* handleDesktopIpc(
      "file:///app/index.html",
      { channel: "desktop:save-token", account: "alice", token: "tok_123" },
      store
    )
    expect(validToken).toEqual({ ok: true, stored: true })
    expect(tokens.get("alice")).toBe("tok_123")
  })
)
