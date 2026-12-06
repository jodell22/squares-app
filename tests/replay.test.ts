import { describe, expect, it } from "vitest"
import { tunedBuckets } from "@/lib/scoring/buckets"
import { classifyPlays, officialQuarterNumbers, projectLiveBoard, snapshotQuarters, squareForBuckets } from "@/lib/scoring/winners"
import { fixturePlays, loadFixture } from "./helpers"

const buckets = tunedBuckets()
const rowBucketIds = buckets.map((bucket) => bucket.id)
const colBucketIds = [...buckets].reverse().map((bucket) => bucket.id)

function owner(row: number, col: number) {
  return `Player ${row}-${col}`
}

function replay(id: string) {
  const game = loadFixture(id)
  const plays = classifyPlays(fixturePlays(game), buckets, game.teams.home.id, game.teams.away.id)
  const quarters = snapshotQuarters(plays, buckets)
  return { game, plays, quarters }
}

describe("Super Bowl LIX replay — Chiefs at Eagles, 2025-02-09", () => {
  const { quarters } = replay("401671889")

  it("marks the four quarter winners from each team's latest kind of score", () => {
    expect(quarters.map((quarter) => [quarter.period, quarter.awayBucketId, quarter.homeBucketId, quarter.awayScore, quarter.homeScore])).toEqual([
      [1, "none", "rush-1-3", 0, 7],
      [2, "none", "pass-9-24", 0, 24],
      [3, "pass-9-24", "special", 6, 34],
      [4, "special", "fg-48-plus", 22, 40],
    ])
  })

  it("gives the trophy to the player on that square after a fixed draw", () => {
    const winners = quarters.map((quarter) => {
      const spot = squareForBuckets(quarter.awayBucketId, quarter.homeBucketId, rowBucketIds, colBucketIds)
      expect(spot).not.toBeNull()
      return { period: quarter.period, owner: owner(spot!.row, spot!.col), row: spot!.row, col: spot!.col }
    })
    expect(winners).toEqual([
      { period: 1, owner: "Player 0-4", row: 0, col: 4 },
      { period: 2, owner: "Player 0-1", row: 0, col: 1 },
      { period: 3, owner: "Player 8-0", row: 8, col: 0 },
      { period: 4, owner: "Player 9-5", row: 9, col: 5 },
    ])
  })

  it("keeps a failed two-point try from moving Kansas City off the 24-yard pass at the end of the third", () => {
    expect(quarters[2].awayBucketId).toBe("pass-9-24")
  })

  it("moves the live square on each scoring play and leaves finished quarters as trophies", () => {
    const { plays } = replay("401671889")
    const inQuarter = (count: number, period: number) =>
      projectLiveBoard({
        plays: plays.slice(0, count),
        buckets,
        status: { state: "in", name: "STATUS_IN_PROGRESS", period },
        rowBucketIds,
        colBucketIds,
      })

    const afterHurtsRush = inQuarter(1, 1)
    expect(afterHurtsRush.trophies).toEqual([])
    expect(afterHurtsRush.current).toMatchObject({ awayBucketId: "none", homeBucketId: "rush-1-3", awayScore: 0, homeScore: 7 })

    const afterElliottFieldGoal = inQuarter(2, 2)
    expect(afterElliottFieldGoal.trophies.map((trophy) => trophy.period)).toEqual([1])
    expect(afterElliottFieldGoal.trophies[0]).toMatchObject({ awayBucketId: "none", homeBucketId: "rush-1-3", row: 0, col: 4 })
    expect(afterElliottFieldGoal.current).toMatchObject({
      awayBucketId: "none",
      homeBucketId: "fg-48-plus",
      awayScore: 0,
      homeScore: 10,
    })
    expect([afterElliottFieldGoal.current?.row, afterElliottFieldGoal.current?.col]).not.toEqual([
      afterElliottFieldGoal.trophies[0].row,
      afterElliottFieldGoal.trophies[0].col,
    ])

    const homeBuckets = ["rush-1-3", "fg-48-plus", "special", "pass-9-24", "fg-lt-30", "special", "special", "fg-48-plus", "fg-48-plus", "fg-48-plus", "fg-48-plus"]
    const awayBuckets = ["none", "none", "none", "none", "none", "none", "pass-9-24", "pass-9-24", "pass-9-24", "special", "special"]
    plays.forEach((play, index) => {
      const frame = inQuarter(index + 1, play.period)
      expect(frame.current?.homeBucketId).toBe(homeBuckets[index])
      expect(frame.current?.awayBucketId).toBe(awayBuckets[index])
      expect(frame.trophies.every((trophy) => trophy.period < play.period)).toBe(true)
    })
  })
})

describe("Ravens at Bengals, 2024-10-06, including overtime", () => {
  it("lets the overtime field goal replace the fourth-quarter bucket on the final", () => {
    const game = loadFixture("401671626")
    const all = classifyPlays(fixturePlays(game), buckets, game.teams.home.id, game.teams.away.id)
    const withOvertime = snapshotQuarters(all, buckets)
    const regulation = snapshotQuarters(
      all.filter((play) => play.period <= 4),
      buckets,
    )

    expect(withOvertime.map((quarter) => [quarter.awayBucketId, quarter.homeBucketId, quarter.awayScore, quarter.homeScore])).toEqual([
      ["rush-1-3", "none", 7, 0],
      ["pass-9-24", "special", 14, 17],
      ["pass-1-8", "pass-1-8", 21, 24],
      ["fg-lt-30", "special", 41, 38],
    ])
    expect(regulation[3].awayBucketId).toBe("fg-48-plus")
    expect(regulation[3].homeScore).toBe(38)
    expect(regulation[3].awayScore).toBe(38)
  })
})

describe("when a quarter result becomes official", () => {
  it("locks the first three quarters during the game and the final only when the game is over", () => {
    expect(officialQuarterNumbers({ state: "pre", name: "STATUS_SCHEDULED", period: 0 })).toEqual([])
    expect(officialQuarterNumbers({ state: "in", name: "STATUS_IN_PROGRESS", period: 1 })).toEqual([])
    expect(officialQuarterNumbers({ state: "in", name: "STATUS_END_PERIOD", period: 1 })).toEqual([1])
    expect(officialQuarterNumbers({ state: "in", name: "STATUS_HALFTIME", period: 2 })).toEqual([1, 2])
    expect(officialQuarterNumbers({ state: "in", name: "STATUS_IN_PROGRESS", period: 4 })).toEqual([1, 2, 3])
    expect(officialQuarterNumbers({ state: "in", name: "STATUS_IN_PROGRESS", period: 5 })).toEqual([1, 2, 3])
    expect(officialQuarterNumbers({ state: "post", name: "STATUS_FINAL", period: 4 })).toEqual([1, 2, 3, 4])
    expect(officialQuarterNumbers({ state: "post", name: "STATUS_FINAL_OVERTIME", period: 5 })).toEqual([1, 2, 3, 4])
  })
})
