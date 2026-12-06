import { getCurrentUser } from "@/lib/auth"
import { getGameDataProvider } from "@/lib/providers"
import type { League } from "@/lib/scoring/types"
import type { ScheduleGame } from "@/lib/providers/types"

function withLeague(games: ScheduleGame[], league: League) {
  return games.map((game) => ({ ...game, league }))
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const url = new URL(request.url)
  const provider = getGameDataProvider()

  if (url.searchParams.get("current") === "1") {
    try {
      if (url.searchParams.get("league") === "all") {
        const [nfl, college] = await Promise.all([
          provider.listCurrentGames("nfl"),
          provider.listCurrentGames("college-football"),
        ])
        return Response.json({ games: [...withLeague(nfl, "nfl"), ...withLeague(college, "college-football")] })
      }
      const league: League = url.searchParams.get("league") === "college-football" ? "college-football" : "nfl"
      const games = await provider.listCurrentGames(league)
      return Response.json({ games: withLeague(games, league) })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load the schedule."
      return Response.json({ error: message }, { status: 502 })
    }
  }

  const league = url.searchParams.get("league") === "college-football" ? "college-football" : "nfl"
  const year = Number(url.searchParams.get("year"))
  const week = Number(url.searchParams.get("week"))
  const seasonType = Number(url.searchParams.get("seasonType") || "2")
  if (!Number.isInteger(year) || year < 2010 || year > 2100) {
    return Response.json({ error: "Pick a season." }, { status: 400 })
  }
  if (!Number.isInteger(week) || week < 1 || week > 18) {
    return Response.json({ error: "Pick a week." }, { status: 400 })
  }
  try {
    const games = await provider.listGames(league as League, { year, week, seasonType: seasonType === 3 ? 3 : 2 })
    return Response.json({ games: withLeague(games, league) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the schedule."
    return Response.json({ error: message }, { status: 502 })
  }
}
