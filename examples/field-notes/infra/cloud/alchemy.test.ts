import { expect, it } from "vitest"
import { FieldNotesCloudStack, isPreviewStage } from "./alchemy.run.ts"

it("defines the Effect-native Alchemy stack with stage branching", () => {
  expect(FieldNotesCloudStack.stackName).toBe("FieldNotesCloud")
  expect(isPreviewStage("prod")).toBe(false)
  expect(isPreviewStage("pr-42")).toBe(true)
})
