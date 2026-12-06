import { readPlayPeriod } from "@/lib/scoring/winners"
import type { League, ProviderPlay } from "@/lib/scoring/types"
import type { GameDataProvider, LiveSituation, ProviderGame, ProviderStatus, ScheduleGame, ScheduleQuery, ScheduleTeam, TeamSide } from "./types"

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/football"

async function espnGet<T>(path: string): Promise<T> {
  const response = await fetch(`${ESPN}/${path}`, {
    headers: {
      accept: "application/json",
      "user-agent": "scoring-plays/1.0 (squares pool)",
    },
    cache: "no-store",
  })
  if (!response.ok) {
    throw new Error(`ESPN returned ${response.status} for ${path}`)
  }
  return (await response.json()) as T
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function str(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : ""
}

function num(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function logoOf(team: Record<string, unknown>): string | null {
  if (typeof team.logo === "string") return team.logo
  const logos = asArray(team.logos)
  const first = asRecord(logos[0])
  return typeof first.href === "string" ? first.href : null
}

function mapScheduleTeam(competitor: Record<string, unknown>): ScheduleTeam {
  const team = asRecord(competitor.team)
  const score = competitor.score
  return {
    id: str(team.id),
    abbreviation: str(team.abbreviation),
    displayName: str(team.displayName || team.name),
    logo: logoOf(team),
    score: score == null || score === "" ? null : num(score),
  }
}

function mapSide(competitor: Record<string, unknown>): TeamSide {
  const team = asRecord(competitor.team)
  const lines = asArray(competitor.linescores).map((line) => num(asRecord(line).displayValue ?? asRecord(line).value))
  return {
    id: str(team.id),
    abbreviation: str(team.abbreviation),
    displayName: str(team.displayName || team.name),
    logo: logoOf(team),
    score: num(competitor.score),
    linescores: lines,
    color: str(team.color) || null,
    alternateColor: str(team.alternateColor) || null,
  }
}

function ballYard(yardsToEndzone: number | null, possession: "home" | "away" | null): number | null {
  if (yardsToEndzone == null || possession == null) return null
  const clamped = Math.max(0, Math.min(100, yardsToEndzone))
  return possession === "away" ? 100 - clamped : clamped
}

export function parseSituation(competition: Record<string, unknown>, homeId: string, awayId: string): LiveSituation | null {
  const situation = asRecord(competition.situation)
  const last = asRecord(situation.lastPlay)
  const text = str(last.text || last.shortText)
  if (!text && situation.down == null && situation.yardLine == null) return null
  const team = asRecord(last.team)
  const teamId = str(team.id || situation.possession)
  const side = teamId === homeId ? "home" : teamId === awayId ? "away" : null
  const start = asRecord(last.start)
  const yards = start.yardsToEndzone == null && situation.yardsToEndzone == null ? null : num(start.yardsToEndzone ?? situation.yardsToEndzone)
  const period = asRecord(last.period)
  const clock = asRecord(last.clock)
  return {
    text: text || "No play description yet",
    teamAbbr: str(team.abbreviation) || null,
    side,
    period: period.number == null && last.period == null ? null : num(period.number ?? last.period),
    clock: str(clock.displayValue || situation.clock) || null,
    down: situation.down == null ? null : num(situation.down),
    distance: situation.distance == null ? null : num(situation.distance),
    ballYard: ballYard(yards, side),
    possession: side,
  }
}

function mapStatus(status: Record<string, unknown>): ProviderStatus {
  const type = asRecord(status.type)
  const state = str(type.state)
  return {
    state: state === "in" || state === "post" ? state : "pre",
    name: str(type.name),
    period: num(status.period),
    clock: str(status.displayClock) || null,
    detail: str(type.shortDetail || type.detail || type.description) || null,
    completed: Boolean(type.completed),
  }
}

function mapPlay(raw: Record<string, unknown>): ProviderPlay | null {
  const id = str(raw.id)
  const text = str(raw.text || raw.shortText)
  if (!id || !text) return null
  const clock = asRecord(raw.clock)
  const type = asRecord(raw.type)
  const scoringType = asRecord(raw.scoringType)
  const team = asRecord(raw.team)
  return {
    id,
    typeText: str(type.text) || null,
    scoringType: str(scoringType.name) || null,
    text,
    period: readPlayPeriod(raw.period) ?? 0,
    clockSeconds: num(clock.value ?? raw.clock),
    homeScore: num(raw.homeScore),
    awayScore: num(raw.awayScore),
    teamId: str(team.id),
  }
}

function mapScoreboard(data: Record<string, unknown>): ScheduleGame[] {
  return asArray(data.events).map((event) => {
    const row = asRecord(event)
    const competition = asRecord(asArray(row.competitions)[0])
    const competitors = asArray(competition.competitors).map(asRecord)
    const home = competitors.find((c) => c.homeAway === "home")
    const away = competitors.find((c) => c.homeAway === "away")
    const status = mapStatus(asRecord(competition.status))
    return {
      eventId: str(row.id),
      name: str(row.name),
      shortName: str(row.shortName || row.name),
      start: str(row.date),
      statusDetail: status.detail ?? "",
      state: status.state,
      home: home ? mapScheduleTeam(home) : { id: "", abbreviation: "HOME", displayName: "Home", logo: null, score: null },
      away: away ? mapScheduleTeam(away) : { id: "", abbreviation: "AWAY", displayName: "Away", logo: null, score: null },
    }
  })
}

export const espnProvider: GameDataProvider = {
  id: "espn",
  async listGames(league: League, query: ScheduleQuery): Promise<ScheduleGame[]> {
    const data = await espnGet<Record<string, unknown>>(
      `${league}/scoreboard?dates=${query.year}&seasontype=${query.seasonType}&week=${query.week}`,
    )
    return mapScoreboard(data)
  },
  async listCurrentGames(league: League): Promise<ScheduleGame[]> {
    const data = await espnGet<Record<string, unknown>>(`${league}/scoreboard`)
    return mapScoreboard(data)
  },
  async getGame(league: League, eventId: string): Promise<ProviderGame> {
    const data = await espnGet<Record<string, unknown>>(`${league}/summary?event=${encodeURIComponent(eventId)}`)
    const header = asRecord(data.header)
    const competition = asRecord(asArray(header.competitions)[0])
    const competitors = asArray(competition.competitors).map(asRecord)
    const home = competitors.find((c) => c.homeAway === "home")
    const away = competitors.find((c) => c.homeAway === "away")
    if (!home || !away) throw new Error("ESPN did not return both teams for this game.")
    const plays = asArray(data.scoringPlays)
      .map((play) => mapPlay(asRecord(play)))
      .filter((play): play is ProviderPlay => play != null)
    const homeSide = mapSide(home)
    const awaySide = mapSide(away)
    return {
      eventId,
      name: `${awaySide.displayName} at ${homeSide.displayName}`,
      start: str(competition.date) || null,
      status: mapStatus(asRecord(competition.status)),
      home: homeSide,
      away: awaySide,
      plays,
      situation: parseSituation(competition, homeSide.id, awaySide.id),
    }
  },
}
