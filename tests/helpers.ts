import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { ProviderPlay } from "@/lib/scoring/types"

const here = dirname(fileURLToPath(import.meta.url))

export type FixtureGame = {
  id: string
  name: string
  status: string
  teams: {
    home: { id: string; abbr: string; name: string; score: string }
    away: { id: string; abbr: string; name: string; score: string }
  }
  linescores: { home: string[]; away: string[] }
  plays: Array<{
    id: string
    typeText: string | null
    scoringType: string | null
    text: string
    period: number
    clock: number
    awayScore: number
    homeScore: number
    teamId: string
  }>
}

export function loadFixture(id: string): FixtureGame {
  return JSON.parse(readFileSync(join(here, "fixtures", `${id}.json`), "utf8")) as FixtureGame
}

export function fixturePlays(game: FixtureGame): ProviderPlay[] {
  return game.plays.map((play) => ({
    id: play.id,
    typeText: play.typeText,
    scoringType: play.scoringType,
    text: play.text,
    period: play.period,
    clockSeconds: play.clock,
    homeScore: play.homeScore,
    awayScore: play.awayScore,
    teamId: play.teamId,
  }))
}
