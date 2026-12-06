import type { League, ProviderPlay } from "@/lib/scoring/types"

export type TeamSide = {
  id: string
  abbreviation: string
  displayName: string
  logo: string | null
  score: number
  linescores: number[]
  color?: string | null
  alternateColor?: string | null
}

export type LiveSituation = {
  text: string
  teamAbbr: string | null
  side: "home" | "away" | null
  period: number | null
  clock: string | null
  down: number | null
  distance: number | null
  /** 0 is the away goal line, 100 is the home goal line. */
  ballYard: number | null
  possession: "home" | "away" | null
}

export type ProviderStatus = {
  state: "pre" | "in" | "post"
  name: string
  period: number
  clock: string | null
  detail: string | null
  completed: boolean
}

export type ProviderGame = {
  eventId: string
  name: string
  start: string | null
  status: ProviderStatus
  home: TeamSide
  away: TeamSide
  plays: ProviderPlay[]
  situation?: LiveSituation | null
}

export type ScheduleTeam = {
  id: string
  abbreviation: string
  displayName: string
  logo: string | null
  score: number | null
}

export type ScheduleGame = {
  eventId: string
  name: string
  shortName: string
  start: string
  statusDetail: string
  state: "pre" | "in" | "post"
  home: ScheduleTeam
  away: ScheduleTeam
}

export type ScheduleQuery = {
  year: number
  week: number
  seasonType: number
}

export interface GameDataProvider {
  id: string
  listGames(league: League, query: ScheduleQuery): Promise<ScheduleGame[]>
  /** ESPN's scoreboard with no week filter: the slate that is on now. */
  listCurrentGames(league: League): Promise<ScheduleGame[]>
  getGame(league: League, eventId: string): Promise<ProviderGame>
}
