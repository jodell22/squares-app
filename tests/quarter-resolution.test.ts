import { describe, expect, it } from "vitest"
import { tunedBuckets } from "@/lib/scoring/buckets"
import type { ProviderPlay } from "@/lib/scoring/types"
import { classifyPlays, readPlayPeriod, resolveBoardQuarters, snapshotQuarters } from "@/lib/scoring/winners"
import { fixturePlays, loadFixture } from "./helpers"

const buckets = tunedBuckets()
const homeId = "home"
const awayId = "away"

function play(input: Partial<ProviderPlay> & Pick<ProviderPlay, "id" | "text" | "homeScore" | "awayScore">): ProviderPlay {
  return {
    typeText: null,
    scoringType: null,
    period: 1,
    clockSeconds: 100,
    teamId: homeId,
    ...input,
  }
}

function board(
  plays: ProviderPlay[],
  status: { state: string; name: string; period: number },
  homeLines: number[],
  awayLines: number[],
) {
  return resolveBoardQuarters({
    plays: classifyPlays(plays, buckets, homeId, awayId),
    buckets,
    status,
    homeLinescores: homeLines,
    awayLinescores: awayLines,
  })
}

const q1Rush = play({
  id: "q1-rush",
  typeText: "Rushing Touchdown",
  text: "Runner 10 Yd Rush (Kick)",
  period: 1,
  clockSeconds: 500,
  homeScore: 7,
  awayScore: 0,
  teamId: homeId,
})
const q1Pass = play({
  id: "q1-pass",
  typeText: "Passing Touchdown",
  text: "Receiver 34 Yd pass from Quarterback (Kick)",
  period: 1,
  clockSeconds: 200,
  homeScore: 7,
  awayScore: 7,
  teamId: awayId,
})
const q2FieldGoal = play({
  id: "q2-fg",
  typeText: "Field Goal Good",
  scoringType: "field-goal",
  text: "Kicker 34 Yd Field Goal",
  period: 0,
  clockSeconds: 600,
  homeScore: 10,
  awayScore: 7,
  teamId: homeId,
})

describe("quarter resolution", () => {
  it("updates only the team that scored and carries the other team's latest score", () => {
    const result = board([q1Rush, q1Pass, q2FieldGoal], { state: "in", name: "STATUS_HALFTIME", period: 2 }, [7, 3], [7, 0])
    const q1 = result.snapshots[0]
    const q2 = result.snapshots[1]
    expect(result.plays.find((item) => item.id === "q2-fg")?.period).toBe(2)
    expect(q1).toMatchObject({ homeBucketId: "rush-4-plus", awayBucketId: "special", homeScore: 7, awayScore: 7 })
    expect(q2).toMatchObject({ homeBucketId: "fg-30-37", awayBucketId: "special", homeScore: 10, awayScore: 7 })
    expect(q2.homeBucketId).not.toBe(q1.homeBucketId)
    expect(q2.awayBucketId).toBe(q1.awayBucketId)
    expect(result.official).toEqual([1, 2])
  })

  it("keeps the same square when neither team scores, instead of clearing the quarter", () => {
    const scored = board([q1Rush, q1Pass, { ...q2FieldGoal, period: 2 }], { state: "in", name: "STATUS_HALFTIME", period: 2 }, [7, 3], [7, 0])
    const quiet = board(
      [q1Rush, q1Pass, { ...q2FieldGoal, period: 2 }],
      { state: "in", name: "STATUS_IN_PROGRESS", period: 4 },
      [7, 3, 0],
      [7, 0, 0],
    )
    const q2 = scored.snapshots[1]
    const q3 = quiet.snapshots[2]
    expect(q3).toMatchObject({
      homeBucketId: q2.homeBucketId,
      awayBucketId: q2.awayBucketId,
      homeScore: 10,
      awayScore: 7,
    })
    expect(quiet.official).toContain(3)
    expect(q3.homeBucketId).not.toBe("")
    expect(q3.awayBucketId).not.toBe("")
  })

  it("does not close a quarter on a missing linescore or stamp a blank period onto the previous quarter", () => {
    const result = board([q1Rush, q1Pass, q2FieldGoal], { state: "in", name: "STATUS_HALFTIME", period: 2 }, [7], [7])
    expect(result.official).toEqual([1])
    expect(result.official).not.toContain(2)
    expect(result.plays.find((item) => item.id === "q2-fg")?.period).toBe(0)
    expect(result.snapshots[0]).toMatchObject({ homeBucketId: "rush-4-plus", awayBucketId: "special" })
    expect(result.snapshots[1]).toMatchObject({ homeBucketId: "rush-4-plus", awayBucketId: "special" })
  })

  it("leaves a normal game's four quarters on the same winners when linescores are complete", () => {
    const game = loadFixture("401671889")
    const plays = classifyPlays(fixturePlays(game), buckets, game.teams.home.id, game.teams.away.id)
    const plain = snapshotQuarters(plays, buckets)
    const resolved = resolveBoardQuarters({
      plays,
      buckets,
      status: { state: "post", name: "STATUS_FINAL", period: 4 },
      homeLinescores: game.linescores.home.map(Number),
      awayLinescores: game.linescores.away.map(Number),
    })
    expect(resolved.snapshots).toEqual(plain)
    expect(resolved.official).toEqual([1, 2, 3, 4])
    expect(resolved.plays.map((item) => item.period)).toEqual(plays.map((item) => item.period))
  })

  it("reads a quarter from the ESPN period object and ignores a blank one", () => {
    expect(readPlayPeriod({ number: 2 })).toBe(2)
    expect(readPlayPeriod({ displayValue: "2nd" })).toBe(2)
    expect(readPlayPeriod("Q3")).toBe(3)
    expect(readPlayPeriod({ number: null })).toBeNull()
    expect(readPlayPeriod(0)).toBeNull()
    expect(readPlayPeriod(undefined)).toBeNull()
  })
})
