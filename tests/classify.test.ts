import { describe, expect, it } from "vitest"
import { classicBuckets, tunedBuckets, validateBuckets } from "@/lib/scoring/buckets"
import { bucketForScore, isSuccessfulTwoPoint, normalizePlay } from "@/lib/scoring/classify"
import type { ProviderPlay } from "@/lib/scoring/types"

const tuned = tunedBuckets()
const classic = classicBuckets()

function play(partial: Partial<ProviderPlay> & Pick<ProviderPlay, "text" | "typeText">): ProviderPlay {
  return {
    id: "p",
    scoringType: partial.typeText === "Field Goal Good" ? "field-goal" : "touchdown",
    period: 1,
    clockSeconds: 100,
    homeScore: 0,
    awayScore: 0,
    teamId: "1",
    ...partial,
  }
}

function tunedId(text: string, typeText: string, points = 7): string {
  const normalized = normalizePlay(play({ text, typeText }), points)
  return bucketForScore(normalized, tuned).id
}

describe("bucket presets", () => {
  it("ships two valid sets of ten", () => {
    expect(validateBuckets(tuned)).toBeNull()
    expect(validateBuckets(classic)).toBeNull()
    expect(new Set(tuned.map((bucket) => bucket.id)).size).toBe(10)
    expect(new Set(classic.map((bucket) => bucket.id)).size).toBe(10)
  })
})

describe("classifier boundaries from real NFL plays", () => {
  const cases: Array<[string, string, number, string]> = [
    ["Daniel Carlson 29 Yd Field Goal", "Field Goal Good", 3, "fg-lt-30"],
    ["Brandon McManus 30 Yd Field Goal", "Field Goal Good", 3, "fg-30-37"],
    ["Brandon McManus 37 Yd Field Goal", "Field Goal Good", 3, "fg-30-37"],
    ["Jake Elliott 38 Yd Field Goal", "Field Goal Good", 3, "fg-38-47"],
    ["Zane Gonzalez 47 Yd Field Goal", "Field Goal Good", 3, "fg-38-47"],
    ["Jake Bates 48 Yd Field Goal", "Field Goal Good", 3, "fg-48-plus"],
    ["James Cook III 3 Yd Rush (Michael Badgley Kick)", "Rushing Touchdown", 7, "rush-1-3"],
    ["D'Andre Swift 4 Yd Rush (Cairo Santos Kick)", "Rushing Touchdown", 6, "rush-4-plus"],
    ["Ashton Jeanty 8 Yd pass from Geno Smith (Daniel Carlson Kick)", "Passing Touchdown", 7, "pass-1-8"],
    ["Hollywood Brown 9 Yd pass from Patrick Mahomes (Harrison Butker Kick)", "Passing Touchdown", 7, "pass-9-24"],
    ["Isaiah Likely 24 Yd pass from Lamar Jackson (Two-Point Pass Conversion Failed)", "Passing Touchdown", 6, "pass-9-24"],
    ["Justin Jefferson 25 Yd pass from Sam Darnold (Will Reichard Kick)", "Passing Touchdown", 7, "special"],
    ["Jack Jones 29 Yd Interception Return (Daniel Carlson Kick)", "Interception Return Touchdown", 7, "special"],
    ["Isaiah Williams 74 Yd Punt Return (Nick Folk Kick)", "Punt Return Touchdown", 7, "special"],
    ["Kene Nwangwu 99 Yd Kickoff Return (Nick Folk Kick)", "Kickoff Return Touchdown", 7, "special"],
    ["Jared Goff Sacked by Dre'Mont Jones For 4 Yd Loss for Safety", "Safety", 2, "special"],
    ["Kelee Ringo Defensive PAT Conversion", "Defensive 2pt Conversion", 2, "special"],
    ["Jonah Williams fumble recovery in the endzone (Chad Ryland Kick)", "Fumble Recovery (Own)", 7, "rush-1-3"],
    ["Xavier Worthy 24 Yd pass from Patrick Mahomes (Two-Point Pass Conversion Failed)", "Passing Touchdown", 6, "pass-9-24"],
    ["DeAndre Hopkins 7 Yd pass from Patrick Mahomes (Patrick Mahomes Pass to Justin Watson for Two-Point Conversion)", "Passing Touchdown", 8, "special"],
  ]

  it.each(cases)("%s → %s", (text, typeText, points, bucketId) => {
    expect(tunedId(text, typeText, points)).toBe(bucketId)
  })

  it("does not let a safety's yardage text become a rushing touchdown", () => {
    expect(tunedId("Jared Goff Sacked by Dre'Mont Jones For 4 Yd Loss for Safety", "Safety", 2)).not.toBe("rush-4-plus")
  })

  it("keeps the classic scoring-plays cuts on the same plays", () => {
    const fg = bucketForScore(normalizePlay(play({ text: "Jake Bates 48 Yd Field Goal", typeText: "Field Goal Good" }), 3), classic)
    const deep = bucketForScore(
      normalizePlay(play({ text: "Justin Jefferson 25 Yd pass from Sam Darnold (Will Reichard Kick)", typeText: "Passing Touchdown" }), 7),
      classic,
    )
    const safety = bucketForScore(
      normalizePlay(play({ text: "Jared Goff Sacked by Dre'Mont Jones For 4 Yd Loss for Safety", typeText: "Safety" }), 2),
      classic,
    )
    expect(fg.id).toBe("fg-45-plus")
    expect(deep.id).toBe("pass-19-plus")
    expect(safety.id).toBe("special")
  })

  it("treats a failed two-point try as no change and a made one as the latest score", () => {
    expect(isSuccessfulTwoPoint("Xavier Worthy 24 Yd pass from Patrick Mahomes (Two-Point Pass Conversion Failed)", 6)).toBe(false)
    expect(
      isSuccessfulTwoPoint("DeAndre Hopkins 7 Yd pass from Patrick Mahomes (Patrick Mahomes Pass to Justin Watson for Two-Point Conversion)", 8),
    ).toBe(true)
  })
})
