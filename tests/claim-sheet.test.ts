import { describe, expect, it } from "vitest"
import {
  CLAIM_SHEET_TITLE,
  RANDOM_SQUARE_LABEL,
  RETURNING_PLAYER_LABEL,
  boardCellSize,
  claimAsLabel,
  parseClaimSheetBody,
  pickRandomOpenSquare,
} from "@/lib/claim-sheet"

describe("claim sheet", () => {
  it("uses the watch-first copy", () => {
    expect(CLAIM_SHEET_TITLE).toBe("Claim this square?")
    expect(claimAsLabel("Ada")).toBe("Claim as Ada")
    expect(claimAsLabel("  Ada   L ")).toBe("Claim as Ada L")
    expect(claimAsLabel("")).toBe("Claim as")
    expect(RETURNING_PLAYER_LABEL).toBe("I already have a name")
    expect(RANDOM_SQUARE_LABEL).toBe("Pick a random open square")
  })

  it("picks only an open square", () => {
    const squares = [
      { row: 0, col: 0, playerName: "Ada" },
      { row: 0, col: 1, playerName: null },
      { row: 1, col: 2, playerName: null },
    ]
    expect(pickRandomOpenSquare(squares, () => 0)).toEqual(squares[1])
    expect(pickRandomOpenSquare(squares, () => 0.99)).toEqual(squares[2])
    expect(pickRandomOpenSquare([{ row: 0, col: 0, playerName: "Ada" }], () => 0)).toBeNull()
  })

  it("keeps 100% and 125% cells at least 44px", () => {
    expect(boardCellSize("100", 20)).toBeGreaterThanOrEqual(44)
    expect(boardCellSize("125", 20)).toBeGreaterThanOrEqual(44)
    expect(boardCellSize("fit", 28)).toBe(28)
    expect(boardCellSize("75", 28)).toBe(33)
  })

  it("rejects a new claim without a 4-digit PIN", () => {
    const parsed = parseClaimSheetBody({ name: "Ada", pin: "12", row: 1, col: 2 })
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) expect(parsed.error).toMatch(/4 digits/)
  })

  it("accepts a random claim for a returning player", () => {
    const parsed = parseClaimSheetBody({ random: true, playerId: "p1", pin: "1234" })
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.value.random).toBe(true)
      expect(parsed.value.row).toBeNull()
      expect(parsed.value.playerId).toBe("p1")
    }
  })

  it("accepts a session token without asking for a PIN again", () => {
    const parsed = parseClaimSheetBody({ token: "abc", row: 4, col: 5 })
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.value.token).toBe("abc")
      expect(parsed.value.row).toBe(4)
      expect(parsed.value.col).toBe(5)
    }
  })

  it("requires a square when the claim is not random", () => {
    const parsed = parseClaimSheetBody({ token: "abc" })
    expect(parsed.ok).toBe(false)
  })
})
