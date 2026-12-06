import { describe, expect, it } from "vitest"
import { autoCloseDue, payLinks, settleBoard, splitPot } from "@/lib/money"

const emptyQuarters = [1, 2, 3, 4].map((period) => ({ period, official: true, row: 0, col: period - 1 }))

describe("splitPot", () => {
  it("gives rounding remainder to the final slice", () => {
    expect(splitPot(1000, [20, 20, 20, 40])).toEqual([200, 200, 200, 400])
    expect(splitPot(1001, [20, 20, 20, 40]).reduce((sum, value) => sum + value, 0)).toBe(1001)
    expect(splitPot(1001, [20, 20, 20, 40])[3]).toBe(401)
    expect(splitPot(0, [20, 20, 20, 40])).toEqual([0, 0, 0, 0])
  })
})

describe("settleBoard", () => {
  const squares = [
    { name: "Mike", paid: true, row: 0, col: 0 },
    { name: "Mike", paid: true, row: 0, col: 1 },
    { name: "Sam", paid: true, row: 0, col: 2 },
    { name: "Sam", paid: false, row: 0, col: 3 },
  ]

  it("rolls an unclaimed quarter into the next purse", () => {
    const result = settleBoard({
      priceCents: 1000,
      payouts: [20, 20, 20, 40],
      squares,
      quarters: [
        { period: 1, official: true, row: 4, col: 4 },
        { period: 2, official: true, row: 0, col: 0 },
        { period: 3, official: true, row: 0, col: 2 },
        { period: 4, official: true, row: 0, col: 1 },
      ],
    })
    expect(result.potCents).toBe(3000)
    expect(result.quarters[0]).toMatchObject({ awarded: false, purseCents: 600, rolledInCents: 0 })
    expect(result.quarters[1]).toMatchObject({ awarded: true, winnerName: "Mike", purseCents: 1200, rolledInCents: 600 })
    expect(result.quarters[3]).toMatchObject({ awarded: true, winnerName: "Mike", purseCents: 1200 })
    expect(result.refundMode).toBe(false)
    expect(result.earnings.find((row) => row.key === "mike")?.cents).toBe(2400)
    expect(result.earnings.find((row) => row.key === "sam")?.cents).toBe(600)
  })

  it("skips an unpaid square when only paid squares can win", () => {
    const result = settleBoard({
      priceCents: 1000,
      payouts: [25, 25, 25, 25],
      onlyPaidSquaresWin: true,
      squares,
      quarters: [
        { period: 1, official: true, row: 0, col: 3 },
        { period: 2, official: true, row: 0, col: 2 },
        { period: 3, official: true, row: null, col: null },
        { period: 4, official: false, row: null, col: null },
      ],
    })
    expect(result.quarters[0].awarded).toBe(false)
    expect(result.quarters[1]).toMatchObject({ awarded: true, winnerName: "Sam", purseCents: 1500, rolledInCents: 750 })
  })

  it("refunds the unawarded pot in proportion to squares paid when the final has no winner", () => {
    const result = settleBoard({
      priceCents: 1000,
      payouts: [50, 0, 0, 50],
      squares,
      quarters: emptyQuarters.map((quarter) => ({ ...quarter, row: 9, col: 9 })),
    })
    expect(result.refundMode).toBe(true)
    expect(result.unawardedCents).toBe(3000)
    const mike = result.refunds.find((row) => row.key === "mike")
    const sam = result.refunds.find((row) => row.key === "sam")
    expect(mike).toMatchObject({ squares: 2, paidSquares: 2, paidCents: 2000, refundCents: 2000 })
    expect(sam).toMatchObject({ squares: 2, paidSquares: 1, paidCents: 1000, refundCents: 1000 })
    expect((mike?.refundCents ?? 0) + (sam?.refundCents ?? 0)).toBe(3000)
  })

  it("refunds only the leftover when earlier quarters were awarded", () => {
    const result = settleBoard({
      priceCents: 500,
      payouts: [50, 50, 0, 0],
      squares: [
        { name: "Ann", paid: true, row: 0, col: 0 },
        { name: "Bo", paid: true, row: 1, col: 0 },
      ],
      quarters: [
        { period: 1, official: true, row: 0, col: 0 },
        { period: 2, official: true, row: 8, col: 8 },
        { period: 3, official: true, row: null, col: null },
        { period: 4, official: true, row: 8, col: 8 },
      ],
    })
    expect(result.quarters[0].awarded).toBe(true)
    expect(result.refundMode).toBe(true)
    expect(result.unawardedCents).toBe(500)
    expect(result.refunds.reduce((sum, row) => sum + row.refundCents, 0)).toBe(500)
  })

  it("groups earnings and refunds by player id when squares share one", () => {
    const result = settleBoard({
      priceCents: 1000,
      payouts: [50, 0, 0, 50],
      squares: [
        { name: "Mike", playerId: "p1", paid: true, row: 0, col: 0 },
        { name: "Mike R", playerId: "p1", paid: true, row: 0, col: 1 },
        { name: "Sam", playerId: "p2", paid: true, row: 0, col: 2 },
      ],
      quarters: [
        { period: 1, official: true, row: 0, col: 0 },
        { period: 2, official: true, row: 9, col: 9 },
        { period: 3, official: true, row: 9, col: 9 },
        { period: 4, official: true, row: 0, col: 1 },
      ],
    })
    expect(result.earnings).toHaveLength(1)
    expect(result.earnings[0]).toMatchObject({ key: "p1", cents: 3000 })
    const rolled = settleBoard({
      priceCents: 1000,
      payouts: [100, 0, 0, 0],
      squares: [
        { name: "Mike", playerId: "p1", paid: true, row: 0, col: 0 },
        { name: "Mike R", playerId: "p1", paid: true, row: 1, col: 0 },
      ],
      quarters: emptyQuarters.map((quarter) => ({ ...quarter, row: 8, col: 8 })),
    })
    expect(rolled.refunds).toEqual([expect.objectContaining({ key: "p1", squares: 2, refundCents: 2000 })])
  })

  it("treats a free board as having no pot", () => {
    const result = settleBoard({
      priceCents: 0,
      payouts: [20, 20, 20, 40],
      squares,
      quarters: [{ period: 1, official: true, row: 0, col: 0 }, ...emptyQuarters.slice(1)],
    })
    expect(result.free).toBe(true)
    expect(result.potCents).toBe(0)
    expect(result.earnings).toEqual([])
    expect(result.refundMode).toBe(false)
  })
})

describe("auto close and pay links", () => {
  it("closes when the board is full or inside five minutes of kickoff", () => {
    const kick = Date.parse("2026-11-15T18:00:00Z")
    expect(autoCloseDue({ claimed: 100, kickoffAt: kick, now: kick - 60 * 60 * 1000 })).toBe(true)
    expect(autoCloseDue({ claimed: 99, kickoffAt: kick, now: kick - 5 * 60 * 1000 })).toBe(true)
    expect(autoCloseDue({ claimed: 99, kickoffAt: kick, now: kick - 5 * 60 * 1000 - 1 })).toBe(false)
    expect(autoCloseDue({ claimed: 10, kickoffAt: null, now: kick })).toBe(false)
  })

  it("builds pay deep links with the amount and note", () => {
    const links = payLinks({ venmo: "@mitch", cashapp: "$mitch", paypal: "mitch" }, 2000, "Squares – Sunday – 2 squares")
    expect(links.map((link) => link.method)).toEqual(["venmo", "cashapp", "paypal"])
    expect(links[0].href).toContain("venmo.com/mitch")
    expect(links[0].href).toContain("amount=20")
    expect(links[0].href).toContain("note=")
    expect(links[1].href).toBe("https://cash.app/$mitch/20")
    expect(links[2].href).toBe("https://paypal.me/mitch/20")
  })
})
