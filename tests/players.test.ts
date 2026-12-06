import { describe, expect, it } from "vitest"
import { NAME_TAKEN, isFourDigitPin, nextPinFailure, normalizePlayerName } from "@/lib/players"

describe("player identity", () => {
  it("normalizes names and only accepts a 4-digit PIN", () => {
    expect(normalizePlayerName("  Mike   R ")).toBe("Mike R")
    expect(normalizePlayerName("")).toBeNull()
    expect(isFourDigitPin("1234")).toBe(true)
    expect(isFourDigitPin("123")).toBe(false)
    expect(isFourDigitPin("12a4")).toBe(false)
  })

  it("locks the PIN after five wrong tries", () => {
    expect(nextPinFailure(3)).toEqual({ attempts: 4, locked: false })
    expect(nextPinFailure(4)).toEqual({ attempts: 5, locked: true })
  })

  it("keeps the duplicate-name warning the player sees", () => {
    expect(NAME_TAKEN).toBe("That name's taken – if it's you, pick it from the list and enter your PIN; otherwise add a last initial.")
  })
})
