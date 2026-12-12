import { expect, it } from "@effect/vitest"
import { scrubRecord, scrubValue } from "./index.ts"

it("redacts sensitive keys and inline email addresses before telemetry export", () => {
  const scrubbed = scrubRecord({
    action: "note.saved",
    noteId: "n-1",
    email: "alice@example.com",
    password: "super-secret-password",
    authorization: "Bearer tok_123",
    nested: {
      apiKey: "key_999",
      summary: "Invited bob@example.org to workspace"
    }
  })

  expect(scrubbed.action).toBe("note.saved")
  expect(scrubbed.noteId).toBe("n-1")
  expect(scrubbed.email).toBe("[redacted]")
  expect(scrubbed.password).toBe("[redacted]")
  expect(scrubbed.authorization).toBe("[redacted]")
  expect(scrubbed.nested).toEqual({
    apiKey: "[redacted]",
    summary: "Invited [redacted-email] to workspace"
  })
  expect(scrubValue("contact support@fieldnotes.test")).toBe("contact [redacted-email]")
})
