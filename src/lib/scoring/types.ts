export type League = "nfl" | "college-football"

export type ScoreFamily = "none" | "field_goal" | "rush_td" | "pass_td" | "special"

export type Side = "home" | "away"

/** One header on the 10×10 board. Yard ranges are inclusive. A null max means no ceiling. */
export type Bucket = {
  id: string
  label: string
  shortLabel: string
  family: ScoreFamily
  /** Inclusive lower bound. Ignored for none and special. */
  minYards: number | null
  /** Inclusive upper bound. Null means no upper bound. */
  maxYards: number | null
  description: string
}

export type NormalizedScore = {
  family: Exclude<ScoreFamily, "none">
  yards: number | null
}

export type ProviderPlay = {
  id: string
  typeText: string | null
  scoringType: string | null
  text: string
  period: number
  clockSeconds: number
  homeScore: number
  awayScore: number
  teamId: string
}

export type ClassifiedPlay = {
  id: string
  period: number
  clockSeconds: number
  sequence: number
  side: Side
  bucketId: string
  family: NormalizedScore["family"]
  yards: number | null
  points: number
  text: string
  homeScore: number
  awayScore: number
}

export type QuarterSnapshot = {
  /** 1, 2, 3, or 4. Period 4 is the final, including overtime. */
  period: 1 | 2 | 3 | 4
  homeBucketId: string
  awayBucketId: string
  homeScore: number
  awayScore: number
}

export type GameStatusName = {
  state: "pre" | "in" | "post"
  name: string
  period: number
}
