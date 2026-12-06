import { autoLabel } from "./buckets"
import type { Bucket, NormalizedScore, ProviderPlay, ScoreFamily } from "./types"

const PASS_TYPES = new Set(["Passing Touchdown", "Pass Reception"])
const RUSH_TYPES = new Set(["Rushing Touchdown"])
const FG_TYPES = new Set(["Field Goal Good"])

const YARD_RE = /(\d+)\s*yd/i

export function isIgnoredScoringPlay(play: Pick<ProviderPlay, "typeText" | "scoringType" | "text">): boolean {
  const type = (play.typeText ?? "").toLowerCase()
  const scoring = (play.scoringType ?? "").toLowerCase()
  if (scoring.includes("extra-point") || scoring === "pat" || scoring === "point-after") return true
  if (type.includes("extra point") || type === "pat") return true
  if (/\bkick\b/i.test(type) && !type.includes("field") && !type.includes("return") && !type.includes("off")) {
    return true
  }
  return false
}

/** A made two-point play becomes the team's latest kind of score. A miss does not. */
export function isSuccessfulTwoPoint(text: string, points: number): boolean {
  const lower = text.toLowerCase()
  const mentions =
    lower.includes("two-point") || lower.includes("two point") || lower.includes("2-point") || lower.includes("2 point")
  if (mentions) {
    if (lower.includes("failed") || lower.includes("no good") || lower.includes("incomplete") || lower.includes("unsuccessful")) {
      return false
    }
    return true
  }
  return points === 8
}

export function parseYards(text: string): number | null {
  const match = YARD_RE.exec(text)
  if (!match) return null
  return Number(match[1])
}

export function familyForPlay(play: Pick<ProviderPlay, "typeText" | "scoringType" | "text">): Exclude<ScoreFamily, "none"> {
  const type = play.typeText ?? ""
  const text = play.text.toLowerCase()
  const scoring = (play.scoringType ?? "").toLowerCase()
  if (FG_TYPES.has(type) || type.toLowerCase().includes("field goal") || scoring === "field-goal") {
    return "field_goal"
  }
  if (PASS_TYPES.has(type) || (type === "Fumble Recovery (Own)" && text.includes("pass"))) return "pass_td"
  if (RUSH_TYPES.has(type) || type === "Fumble Recovery (Own)") return "rush_td"
  return "special"
}

export function normalizePlay(play: Pick<ProviderPlay, "typeText" | "scoringType" | "text">, points: number): NormalizedScore {
  let family = familyForPlay(play)
  const yards = family === "special" ? parseYards(play.text) : (parseYards(play.text) ?? 0)
  if ((family === "pass_td" || family === "rush_td") && isSuccessfulTwoPoint(play.text, points)) {
    family = "special"
  }
  return { family, yards: family === "special" ? yards : yards }
}

function containsYards(bucket: Bucket, yards: number): boolean {
  const min = bucket.minYards ?? 0
  const max = bucket.maxYards
  if (yards < min) return false
  if (max == null) return true
  return yards <= max
}

export function bucketForScore(score: NormalizedScore, buckets: Bucket[]): Bucket {
  if (score.family !== "special") {
    const matches = buckets.filter(
      (bucket) => bucket.family === score.family && containsYards(bucket, score.yards ?? 0),
    )
    if (matches.length > 0) {
      matches.sort((a, b) => {
        const span = (item: Bucket) => (item.maxYards ?? 999) - (item.minYards ?? 0)
        return span(a) - span(b)
      })
      return matches[0]
    }
  }
  const special = buckets.find((bucket) => bucket.family === "special")
  if (!special) throw new Error("Bucket set is missing a special bucket")
  return special
}

export function withAutoLabels(buckets: Bucket[]): Bucket[] {
  return buckets.map((item) => {
    if (item.family === "none" || item.family === "special") return item
    const labels = autoLabel(item)
    return { ...item, ...labels }
  })
}
