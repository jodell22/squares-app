import { noneBucketId } from "./buckets"
import type { Bucket, ClassifiedPlay, ProviderPlay, QuarterSnapshot, Side } from "./types"
import { bucketForScore, isIgnoredScoringPlay, normalizePlay } from "./classify"

export function sortPlays<T extends { period: number; clockSeconds: number; id: string }>(plays: T[]): T[] {
  return [...plays].sort((a, b) => a.period - b.period || b.clockSeconds - a.clockSeconds || a.id.localeCompare(b.id))
}

export function classifyPlays(
  plays: ProviderPlay[],
  buckets: Bucket[],
  homeTeamId: string,
  awayTeamId: string,
): ClassifiedPlay[] {
  const ordered = sortPlays(plays)
  let prevHome = 0
  let prevAway = 0
  const classified: ClassifiedPlay[] = []
  for (const play of ordered) {
    const homeScore = play.homeScore
    const awayScore = play.awayScore
    const homeDelta = homeScore - prevHome
    const awayDelta = awayScore - prevAway
    prevHome = homeScore
    prevAway = awayScore
    if (isIgnoredScoringPlay(play)) continue
    const side = sideForPlay(play, homeTeamId, awayTeamId, homeDelta, awayDelta)
    if (!side) continue
    const points = side === "home" ? homeDelta : awayDelta
    const normalized = normalizePlay(play, points)
    const bucket = bucketForScore(normalized, buckets)
    classified.push({
      id: play.id,
      period: play.period,
      clockSeconds: play.clockSeconds,
      sequence: classified.length,
      side,
      bucketId: bucket.id,
      family: normalized.family,
      yards: normalized.yards,
      points,
      text: play.text,
      homeScore,
      awayScore,
    })
  }
  return classified
}

function sideForPlay(
  play: ProviderPlay,
  homeTeamId: string,
  awayTeamId: string,
  homeDelta: number,
  awayDelta: number,
): Side | null {
  if (play.teamId && play.teamId === homeTeamId) return "home"
  if (play.teamId && play.teamId === awayTeamId) return "away"
  if (homeDelta > 0 && awayDelta <= 0) return "home"
  if (awayDelta > 0 && homeDelta <= 0) return "away"
  return null
}

/**
 * Latest kind of score at the end of each quarter.
 * The fourth result is the final score, after overtime if there is any.
 * A team that has not scored stays on None. Scores carry forward across quarters.
 */
export function snapshotQuarters(plays: ClassifiedPlay[], buckets: Bucket[]): QuarterSnapshot[] {
  const none = noneBucketId(buckets)
  const ordered = [...plays].sort((a, b) => a.sequence - b.sequence)
  let home = none
  let away = none
  let homeScore = 0
  let awayScore = 0
  const apply = (play: ClassifiedPlay) => {
    if (play.side === "home") home = play.bucketId
    else away = play.bucketId
    homeScore = play.homeScore
    awayScore = play.awayScore
  }
  const snapshots: QuarterSnapshot[] = []
  for (const period of [1, 2, 3] as const) {
    for (const play of ordered) {
      if (play.period === period) apply(play)
    }
    snapshots.push({ period, homeBucketId: home, awayBucketId: away, homeScore, awayScore })
  }
  for (const play of ordered) {
    if (play.period >= 4) apply(play)
  }
  snapshots.push({ period: 4, homeBucketId: home, awayBucketId: away, homeScore, awayScore })
  return snapshots
}

export function squareForBuckets(
  awayBucketId: string,
  homeBucketId: string,
  rowBucketIds: string[],
  colBucketIds: string[],
): { row: number; col: number } | null {
  const row = rowBucketIds.indexOf(awayBucketId)
  const col = colBucketIds.indexOf(homeBucketId)
  if (row < 0 || col < 0) return null
  return { row, col }
}

/**
 * ESPN period on a scoring play. Missing, null, and 0 are not a quarter.
 * "2nd" and { displayValue: "2nd" } count. A blank period must not be treated as "nothing scored".
 */
export function readPlayPeriod(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1) return value
  if (typeof value === "string") {
    const trimmed = value.trim().toLowerCase()
    if (trimmed === "ot" || trimmed.startsWith("ot ")) return 5
    const match = trimmed.match(/\d+/)
    if (!match) return null
    const parsed = Number(match[0])
    return parsed >= 1 ? parsed : null
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>
    if (record.number != null && record.number !== "") {
      const fromNumber = readPlayPeriod(typeof record.number === "number" ? record.number : String(record.number))
      if (fromNumber) return fromNumber
    }
    if (record.displayValue != null) return readPlayPeriod(record.displayValue)
  }
  return null
}

/**
 * Which quarter a cumulative score falls in, using each team's per-quarter points.
 * A missing linescore entry is not zero and is not the previous quarter's points.
 * Returns null until both teams have a linescore through the quarter that contains the score.
 */
export function quarterForCumulativeScore(
  homeScore: number,
  awayScore: number,
  homeLines: number[],
  awayLines: number[],
): number | null {
  let home = 0
  let away = 0
  const periods = Math.min(homeLines.length, awayLines.length)
  for (let index = 0; index < periods; index++) {
    const homePoints = homeLines[index]
    const awayPoints = awayLines[index]
    if (homePoints == null || awayPoints == null) return null
    home += homePoints
    away += awayPoints
    if (homeScore <= home && awayScore <= away) return index + 1
  }
  return null
}

function cumulativeThrough(quarter: number, homeLines: number[], awayLines: number[]): { home: number; away: number } | null {
  if (homeLines.length < quarter || awayLines.length < quarter) return null
  let home = 0
  let away = 0
  for (let index = 0; index < quarter; index++) {
    if (homeLines[index] == null || awayLines[index] == null) return null
    home += homeLines[index]
    away += awayLines[index]
  }
  return { home, away }
}

/** Fill a blank period from the linescores. Leave a real period alone. */
export function periodsForPlays<T extends { period: number; homeScore: number; awayScore: number }>(
  plays: T[],
  homeLinescores: number[] | null | undefined,
  awayLinescores: number[] | null | undefined,
): T[] {
  const homeLines = homeLinescores ?? []
  const awayLines = awayLinescores ?? []
  if (!homeLines.length && !awayLines.length) return plays
  return plays.map((play) => {
    if (play.period >= 1) return play
    const period = quarterForCumulativeScore(play.homeScore, play.awayScore, homeLines, awayLines)
    return period ? { ...play, period } : play
  })
}

/**
 * Quarters whose winner can be stored.
 * The clock has to say the period is over, and both teams need a linescore for it,
 * including a real 0. A short linescore does not close the quarter on the previous score.
 * A scoring play we still cannot place also holds the quarter it might belong to.
 */
export function quartersReady(
  status: { state: string; name: string; period: number },
  homeLinescores: number[] | null | undefined,
  awayLinescores: number[] | null | undefined,
  plays: Array<{ period: number; homeScore: number; awayScore: number }> = [],
): Array<1 | 2 | 3 | 4> {
  let official = officialQuarterNumbers(status)
  const homeLines = homeLinescores ?? []
  const awayLines = awayLinescores ?? []
  const linesKnown = homeLines.length > 0 || awayLines.length > 0
  if (linesKnown) {
    official = official.filter((quarter) => homeLines.length >= quarter && awayLines.length >= quarter)
  }
  const unplaced = plays.filter((play) => play.period < 1)
  if (!unplaced.length || !linesKnown) return official
  return official.filter((quarter) => {
    const end = cumulativeThrough(quarter, homeLines, awayLines)
    if (!end) return false
    return unplaced.every((play) => play.homeScore > end.home || play.awayScore > end.away)
  })
}

export function resolveBoardQuarters(input: {
  plays: ClassifiedPlay[]
  buckets: Bucket[]
  status: { state: string; name: string; period: number }
  homeLinescores?: number[] | null
  awayLinescores?: number[] | null
}): { plays: ClassifiedPlay[]; snapshots: QuarterSnapshot[]; official: Array<1 | 2 | 3 | 4> } {
  const plays = periodsForPlays(input.plays, input.homeLinescores, input.awayLinescores)
  return {
    plays,
    snapshots: snapshotQuarters(plays, input.buckets),
    official: quartersReady(input.status, input.homeLinescores, input.awayLinescores, plays),
  }
}

/** Which quarter results are official given an ESPN-style status. Final includes overtime. */
export function officialQuarterNumbers(status: { state: string; name: string; period: number }): Array<1 | 2 | 3 | 4> {
  const final = status.state === "post" || status.name.includes("FINAL")
  if (final) return [1, 2, 3, 4]
  const period = status.period || 0
  if (status.name === "STATUS_HALFTIME") return [1, 2]
  if (status.name === "STATUS_END_PERIOD" || status.name === "STATUS_END_OF_PERIOD") {
    return ([1, 2, 3] as const).filter((quarter) => quarter <= period)
  }
  return ([1, 2, 3] as const).filter((quarter) => period > quarter)
}

export type LiveSquare = {
  awayBucketId: string
  homeBucketId: string
  row: number | null
  col: number | null
  homeScore: number
  awayScore: number
}

export type TrophySquare = LiveSquare & { period: 1 | 2 | 3 | 4 }

/**
 * What the board should show at a moment in a game.
 * Trophies are finished quarters only. `current` is the square that is winning
 * right now, from each team's latest kind of score, and is null once the game is final.
 */
export function projectLiveBoard(input: {
  plays: ClassifiedPlay[]
  buckets: Bucket[]
  status: { state: string; name: string; period: number }
  rowBucketIds: string[] | null
  colBucketIds: string[] | null
}): {
  homeScore: number
  awayScore: number
  officialPeriods: Array<1 | 2 | 3 | 4>
  trophies: TrophySquare[]
  current: LiveSquare | null
} {
  const snapshots = snapshotQuarters(input.plays, input.buckets)
  const official = officialQuarterNumbers(input.status)
  const latest = latestBuckets(input.plays, input.buckets)
  const ordered = [...input.plays].sort((a, b) => a.sequence - b.sequence)
  const last = ordered[ordered.length - 1]
  const homeScore = last?.homeScore ?? 0
  const awayScore = last?.awayScore ?? 0
  const place = (awayBucketId: string, homeBucketId: string) => {
    if (!input.rowBucketIds || !input.colBucketIds) return { row: null, col: null }
    const spot = squareForBuckets(awayBucketId, homeBucketId, input.rowBucketIds, input.colBucketIds)
    return { row: spot?.row ?? null, col: spot?.col ?? null }
  }
  const trophies: TrophySquare[] = snapshots
    .filter((snapshot) => official.includes(snapshot.period))
    .map((snapshot) => ({
      period: snapshot.period,
      awayBucketId: snapshot.awayBucketId,
      homeBucketId: snapshot.homeBucketId,
      ...place(snapshot.awayBucketId, snapshot.homeBucketId),
      homeScore: snapshot.homeScore,
      awayScore: snapshot.awayScore,
    }))
  const current =
    input.status.state === "in"
      ? {
          awayBucketId: latest.away,
          homeBucketId: latest.home,
          ...place(latest.away, latest.home),
          homeScore,
          awayScore,
        }
      : null
  return { homeScore, awayScore, officialPeriods: official, trophies, current }
}

export function latestBuckets(plays: ClassifiedPlay[], buckets: Bucket[]): { home: string; away: string } {
  const none = noneBucketId(buckets)
  let home = none
  let away = none
  for (const play of [...plays].sort((a, b) => a.sequence - b.sequence)) {
    if (play.side === "home") home = play.bucketId
    else away = play.bucketId
  }
  return { home, away }
}

export function shuffleInPlace<T>(items: T[], randomInt: (exclusiveMax: number) => number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    const swap = copy[i]
    copy[i] = copy[j]
    copy[j] = swap
  }
  return copy
}
