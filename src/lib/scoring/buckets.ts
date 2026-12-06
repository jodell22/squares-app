import type { Bucket, ScoreFamily } from "./types"

function bucket(
  id: string,
  label: string,
  shortLabel: string,
  family: ScoreFamily,
  minYards: number | null,
  maxYards: number | null,
  description: string,
): Bucket {
  return { id, label, shortLabel, family, minYards, maxYards, description }
}

/**
 * Default board, tuned on every final NFL game from the 2024 and 2025
 * regular seasons and playoffs (572 games, 2,288 quarter-ends).
 *
 * Field goals are the latest score about 38% of the time, so they get four
 * bands. Passing touchdowns of 25+ yards are folded into the defensive /
 * special-teams bucket so that row is about 11% instead of the 4.6% a pure
 * D/ST column gets. Every header then lands between 8.9% and 11.5%.
 */
export function tunedBuckets(): Bucket[] {
  return [
    bucket(
      "none",
      "None",
      "None",
      "none",
      null,
      null,
      "The team has not scored yet.",
    ),
    bucket(
      "fg-lt-30",
      "FG <30",
      "FG <30",
      "field_goal",
      0,
      29,
      "A field goal of 29 yards or less.",
    ),
    bucket(
      "fg-30-37",
      "FG 30–37",
      "FG 30–37",
      "field_goal",
      30,
      37,
      "A field goal of 30 to 37 yards.",
    ),
    bucket(
      "fg-38-47",
      "FG 38–47",
      "FG 38–47",
      "field_goal",
      38,
      47,
      "A field goal of 38 to 47 yards.",
    ),
    bucket(
      "fg-48-plus",
      "FG 48+",
      "FG 48+",
      "field_goal",
      48,
      null,
      "A field goal of 48 yards or more.",
    ),
    bucket(
      "rush-1-3",
      "Rush TD 1–3",
      "Rush 1–3",
      "rush_td",
      0,
      3,
      "A rushing touchdown of 3 yards or fewer, including a goal-line score.",
    ),
    bucket(
      "rush-4-plus",
      "Rush TD 4+",
      "Rush 4+",
      "rush_td",
      4,
      null,
      "A rushing touchdown of 4 yards or more.",
    ),
    bucket(
      "pass-1-8",
      "Pass TD 1–8",
      "Pass 1–8",
      "pass_td",
      0,
      8,
      "A passing touchdown of 8 yards or fewer.",
    ),
    bucket(
      "pass-9-24",
      "Pass TD 9–24",
      "Pass 9–24",
      "pass_td",
      9,
      24,
      "A passing touchdown of 9 to 24 yards.",
    ),
    bucket(
      "special",
      "Pass 25+ / D/ST",
      "Pass 25+ / D/ST",
      "special",
      null,
      null,
      "A passing touchdown of 25 or more yards, or any defensive or special-teams score: interception, fumble, punt or kick return, blocked kick, safety, or a successful two-point play.",
    ),
  ]
}

/**
 * The ten headers used by superbowlsquares.org Scoring Plays, kept so a host
 * can run that exact board. Defensive scores are their own column (~4.6%).
 */
export function classicBuckets(): Bucket[] {
  return [
    bucket("none", "None", "None", "none", null, null, "The team has not scored yet."),
    bucket("fg-lt-33", "FG <33", "FG <33", "field_goal", 0, 32, "A field goal of 32 yards or less."),
    bucket("fg-33-44", "FG 33–44", "FG 33–44", "field_goal", 33, 44, "A field goal of 33 to 44 yards."),
    bucket("fg-45-plus", "FG 45+", "FG 45+", "field_goal", 45, null, "A field goal of 45 yards or more."),
    bucket("rush-1-3", "Rush TD 1–3", "Rush 1–3", "rush_td", 0, 3, "A rushing touchdown of 1 to 3 yards."),
    bucket("rush-4-plus", "Rush TD 4+", "Rush 4+", "rush_td", 4, null, "A rushing touchdown of 4 yards or more."),
    bucket("pass-1-6", "Pass TD 1–6", "Pass 1–6", "pass_td", 0, 6, "A passing touchdown of 1 to 6 yards."),
    bucket("pass-7-18", "Pass TD 7–18", "Pass 7–18", "pass_td", 7, 18, "A passing touchdown of 7 to 18 yards."),
    bucket("pass-19-plus", "Pass TD 19+", "Pass 19+", "pass_td", 19, null, "A passing touchdown of 19 yards or more."),
    bucket(
      "special",
      "D/ST or 2-pt",
      "D/ST or 2-pt",
      "special",
      null,
      null,
      "A defensive or special-teams touchdown, a safety, or a successful two-point play. A kicked extra point does not count.",
    ),
  ]
}

export type BucketPresetId = "tuned" | "classic"

export function bucketsForPreset(preset: BucketPresetId): Bucket[] {
  return preset === "classic" ? classicBuckets() : tunedBuckets()
}

export function cloneBuckets(buckets: Bucket[]): Bucket[] {
  return buckets.map((bucket) => ({ ...bucket }))
}

const YARD_FAMILIES = new Set<ScoreFamily>(["field_goal", "rush_td", "pass_td"])

export function autoLabel(bucket: Bucket): { label: string; shortLabel: string } {
  if (bucket.family === "none") return { label: "None", shortLabel: "None" }
  if (bucket.family === "special") {
    return { label: bucket.label || "Special", shortLabel: bucket.shortLabel || "Special" }
  }
  const prefix =
    bucket.family === "field_goal" ? "FG" : bucket.family === "rush_td" ? "Rush" : "Pass"
  const min = bucket.minYards ?? 0
  const max = bucket.maxYards
  let short: string
  if (max == null) short = `${prefix} ${Math.max(min, 1)}+`
  else if (min <= 1) short = `${prefix} <${max + 1}`
  else short = `${prefix} ${min}–${max}`
  const label = bucket.family === "field_goal" ? short : short.replace(prefix, `${prefix} TD`)
  return { label, shortLabel: short }
}

export function validateBuckets(buckets: Bucket[]): string | null {
  if (buckets.length !== 10) return "A board needs exactly 10 kinds of score."
  if (new Set(buckets.map((b) => b.id)).size !== 10) return "Each kind of score needs its own id."
  if (buckets.filter((b) => b.family === "none").length !== 1) return "Include exactly one None bucket."
  if (buckets.filter((b) => b.family === "special").length !== 1) {
    return "Include exactly one special bucket."
  }
  for (const item of buckets) {
    if (!item.label.trim() || !item.shortLabel.trim()) return "Every kind of score needs a label."
    if (!YARD_FAMILIES.has(item.family)) continue
    const min = item.minYards ?? 0
    if (item.maxYards != null && min > item.maxYards) return `${item.label} has a backwards yard range.`
    if (min < 0 || (item.maxYards != null && item.maxYards > 120)) {
      return `${item.label} has a yard line that isn't a football play.`
    }
  }
  for (const family of ["field_goal", "rush_td", "pass_td"] as const) {
    const ranges = buckets
      .filter((b) => b.family === family)
      .map((b) => [b.minYards ?? 0, b.maxYards ?? Number.POSITIVE_INFINITY] as const)
      .sort((a, b) => a[0] - b[0])
    for (let i = 1; i < ranges.length; i++) {
      if (ranges[i][0] <= ranges[i - 1][1]) {
        return "Two yard ranges overlap. Yards that match nothing land on the special bucket, but two buckets can't claim the same yards."
      }
    }
  }
  return null
}

export function noneBucketId(buckets: Bucket[]): string {
  const none = buckets.find((b) => b.family === "none")
  if (!none) throw new Error("Bucket set is missing None")
  return none.id
}

export function bucketById(buckets: Bucket[], id: string): Bucket | undefined {
  return buckets.find((b) => b.id === id)
}
