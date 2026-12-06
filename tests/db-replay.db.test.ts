import { readFileSync } from "node:fs"
import { afterAll, beforeAll, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { tunedBuckets } from "@/lib/scoring/buckets"
import { getDb } from "@/lib/db"
import { grids, quarterResults, squares, users } from "@/lib/db/schema"
import { applyProviderGame } from "@/lib/game-sync"
import { createId } from "@/lib/ids"
import { fixturePlays, loadFixture } from "./helpers"
import type { ProviderGame } from "@/lib/providers/types"

const game = loadFixture("401671889")
const buckets = tunedBuckets()
const rowBucketIds = buckets.map((bucket) => bucket.id)
const colBucketIds = [...buckets].reverse().map((bucket) => bucket.id)

beforeAll(async () => {
  const postgres = (await import("postgres")).default
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 })
  const file = readFileSync(new URL("../drizzle/0000_init.sql", import.meta.url), "utf8")
  await sql.unsafe(file)
  await sql`truncate table quarter_results, scoring_plays, squares, grids, users cascade`
  await sql.end()
})

afterAll(async () => {
  const { getSql } = await import("@/lib/db")
  await getSql().end({ timeout: 1 })
})

it("replays Super Bowl LIX onto a drawn board and marks the winning players", async () => {
  const db = getDb()
  const hostId = createId()
  const gridId = createId()
  await db.insert(users).values({
    id: hostId,
    email: "host@example.com",
    name: "Mitch",
    passwordHash: "scrypt:test:test",
  })
  await db.insert(grids).values({
    id: gridId,
    slug: "super-bowl-lix-test",
    hostId,
    name: "Super Bowl LIX",
    rules: "Replay test rules for the board.",
    league: "nfl",
    eventId: game.id,
    gameName: game.name,
    homeTeamId: game.teams.home.id,
    awayTeamId: game.teams.away.id,
    homeAbbr: game.teams.home.abbr,
    awayAbbr: game.teams.away.abbr,
    homeName: game.teams.home.name,
    awayName: game.teams.away.name,
    priceCents: 1000,
    payouts: [20, 20, 20, 40],
    status: "drawn",
    bucketPreset: "tuned",
    buckets,
    rowBucketIds,
    colBucketIds,
  })
  await db.insert(squares).values(
    Array.from({ length: 100 }, (_, index) => {
      const row = Math.floor(index / 10)
      const col = index % 10
      return {
        id: createId(),
        gridId,
        row,
        col,
        playerName: `Player ${row}-${col}`,
        paid: true,
      }
    }),
  )

  const providerGame: ProviderGame = {
    eventId: game.id,
    name: game.name,
    start: "2025-02-09T23:30:00Z",
    status: { state: "post", name: "STATUS_FINAL", period: 4, clock: "0:00", detail: "Final", completed: true },
    home: {
      id: game.teams.home.id,
      abbreviation: game.teams.home.abbr,
      displayName: game.teams.home.name,
      logo: null,
      score: 40,
      linescores: game.linescores.home.map(Number),
    },
    away: {
      id: game.teams.away.id,
      abbreviation: game.teams.away.abbr,
      displayName: game.teams.away.name,
      logo: null,
      score: 22,
      linescores: game.linescores.away.map(Number),
    },
    plays: fixturePlays(game),
  }
  await applyProviderGame(gridId, providerGame)

  const results = await db.select().from(quarterResults).where(eq(quarterResults.gridId, gridId))
  const claimed = await db.select().from(squares).where(eq(squares.gridId, gridId))
  const winner = (period: number) => {
    const result = results.find((row) => row.period === period)
    expect(result?.official).toBe(true)
    const square = claimed.find((item) => item.row === result?.row && item.col === result?.col)
    return square?.playerName
  }
  expect(winner(1)).toBe("Player 0-4")
  expect(winner(2)).toBe("Player 0-1")
  expect(winner(3)).toBe("Player 8-0")
  expect(winner(4)).toBe("Player 9-5")
  expect(results).toHaveLength(4)
})
