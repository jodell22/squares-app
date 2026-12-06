import { and, eq, sql } from "drizzle-orm"
import { getDb } from "./db"
import { grids, quarterResults, scoringPlays, squares, type GridRow } from "./db/schema"
import { createId } from "./ids"
import { getGameDataProvider, type ProviderGame } from "./providers"
import type { Bucket } from "./scoring/types"
import { classifyPlays, resolveBoardQuarters, snapshotQuarters, squareForBuckets } from "./scoring/winners"
import { boardPlayers, paymentReports, playerSettlements } from "./db/schema"

function shouldRefresh(grid: GridRow, force: boolean): boolean {
  if (force) return true
  if (!grid.lastSyncedAt) return true
  const age = Date.now() - grid.lastSyncedAt.getTime()
  if (grid.gameState === "post") return false
  if (grid.gameState === "in") return age > 8_000
  return age > 60_000
}

export async function syncGridById(gridId: string, opts?: { force?: boolean }): Promise<void> {
  const db = getDb()
  const [grid] = await db.select().from(grids).where(eq(grids.id, gridId)).limit(1)
  if (!grid) return
  if (!shouldRefresh(grid, Boolean(opts?.force))) return
  try {
    const provider = getGameDataProvider()
    const game = await provider.getGame(grid.league as "nfl" | "college-football", grid.eventId)
    await applyProviderGame(gridId, game)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Score feed failed"
    await db.update(grids).set({ syncError: message, lastSyncedAt: new Date() }).where(eq(grids.id, gridId))
  }
}

export async function applyProviderGame(gridId: string, game: ProviderGame): Promise<void> {
  const db = getDb()
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${gridId}))`)
    const [grid] = await tx.select().from(grids).where(eq(grids.id, gridId)).limit(1)
    if (!grid) return
    const buckets = grid.buckets as Bucket[]
    const classified = classifyPlays(game.plays, buckets, grid.homeTeamId, grid.awayTeamId)
    const resolved = resolveBoardQuarters({
      plays: classified,
      buckets,
      status: game.status,
      homeLinescores: game.home.linescores,
      awayLinescores: game.away.linescores,
    })
    await tx.delete(scoringPlays).where(eq(scoringPlays.gridId, gridId))
    if (resolved.plays.length) {
      await tx.insert(scoringPlays).values(
        resolved.plays.map((play) => ({
          id: createId(),
          gridId,
          providerPlayId: play.id,
          period: play.period,
          clockSeconds: play.clockSeconds,
          sequence: play.sequence,
          side: play.side,
          bucketId: play.bucketId,
          family: play.family,
          yards: play.yards,
          points: play.points,
          text: play.text,
          homeScore: play.homeScore,
          awayScore: play.awayScore,
        })),
      )
    }
    await tx
      .update(grids)
      .set({
        homeScore: game.home.score,
        awayScore: game.away.score,
        homeLinescores: game.home.linescores,
        awayLinescores: game.away.linescores,
        gameState: game.status.state,
        gameStatusName: game.status.name,
        gamePeriod: game.status.period,
        gameClock: game.status.clock,
        gameDetail: game.status.detail,
        lastSyncedAt: new Date(),
        syncError: null,
        kickoffAt: grid.kickoffAt ?? (game.start ? new Date(game.start) : null),
        homeColor: game.home.color ?? grid.homeColor,
        homeAltColor: game.home.alternateColor ?? grid.homeAltColor,
        awayColor: game.away.color ?? grid.awayColor,
        awayAltColor: game.away.alternateColor ?? grid.awayAltColor,
        liveSituation: game.situation ?? grid.liveSituation,
      })
      .where(eq(grids.id, gridId))

    await writeQuarterResults(
      tx,
      {
        ...grid,
        rowBucketIds: grid.rowBucketIds,
        colBucketIds: grid.colBucketIds,
        buckets,
      },
      resolved,
    )
  })
}

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0]

async function writeQuarterResults(
  tx: Tx,
  grid: Pick<GridRow, "id" | "buckets" | "rowBucketIds" | "colBucketIds">,
  resolved: ReturnType<typeof resolveBoardQuarters>,
) {
  const snapshots = resolved.snapshots
  const official = new Set(resolved.official)
  const manual = await tx
    .select()
    .from(quarterResults)
    .where(and(eq(quarterResults.gridId, grid.id), eq(quarterResults.source, "manual")))
  const manualPeriods = new Set(manual.map((row) => row.period))

  for (const snap of snapshots) {
    if (manualPeriods.has(snap.period)) continue
    if (!official.has(snap.period)) {
      await tx
        .delete(quarterResults)
        .where(and(eq(quarterResults.gridId, grid.id), eq(quarterResults.period, snap.period), eq(quarterResults.source, "auto")))
      continue
    }
    const spot =
      grid.rowBucketIds && grid.colBucketIds
        ? squareForBuckets(snap.awayBucketId, snap.homeBucketId, grid.rowBucketIds, grid.colBucketIds)
        : null
    const values = {
      homeBucketId: snap.homeBucketId,
      awayBucketId: snap.awayBucketId,
      row: spot?.row ?? null,
      col: spot?.col ?? null,
      homeScore: snap.homeScore,
      awayScore: snap.awayScore,
      official: true,
      source: "auto" as const,
    }
    await tx
      .insert(quarterResults)
      .values({ id: createId(), gridId: grid.id, period: snap.period, ...values })
      .onConflictDoUpdate({
        target: [quarterResults.gridId, quarterResults.period],
        set: values,
      })
  }
}

export async function remapDrawnSquares(gridId: string): Promise<void> {
  const db = getDb()
  const [grid] = await db.select().from(grids).where(eq(grids.id, gridId)).limit(1)
  if (!grid?.rowBucketIds || !grid.colBucketIds) return
  const rows = await db.select().from(quarterResults).where(eq(quarterResults.gridId, gridId))
  for (const row of rows) {
    if (row.source === "manual") {
      const spot = squareForBuckets(row.awayBucketId, row.homeBucketId, grid.rowBucketIds, grid.colBucketIds)
      await db.update(quarterResults).set({ row: spot?.row ?? null, col: spot?.col ?? null }).where(eq(quarterResults.id, row.id))
    }
  }
  const plays = await db.select().from(scoringPlays).where(eq(scoringPlays.gridId, gridId))
  if (!plays.length && grid.gameState === "pre") return
  const classified = plays.map((play) => ({
    id: play.providerPlayId,
    period: play.period,
    clockSeconds: play.clockSeconds,
    sequence: play.sequence,
    side: play.side as "home" | "away",
    bucketId: play.bucketId,
    family: play.family as "field_goal" | "rush_td" | "pass_td" | "special",
    yards: play.yards,
    points: play.points,
    text: play.text,
    homeScore: play.homeScore,
    awayScore: play.awayScore,
  }))
  const snapshots = snapshotQuarters(classified, grid.buckets)
  for (const snap of snapshots) {
    const existing = rows.find((row) => row.period === snap.period)
    if (!existing || existing.source === "manual" || !existing.official) continue
    const spot = squareForBuckets(snap.awayBucketId, snap.homeBucketId, grid.rowBucketIds, grid.colBucketIds)
    await db.update(quarterResults).set({ row: spot?.row ?? null, col: spot?.col ?? null }).where(eq(quarterResults.id, existing.id))
  }
}

export async function loadGridBundle(where: { id?: string; slug?: string }) {
  const db = getDb()
  const [grid] = await db
    .select()
    .from(grids)
    .where(where.id ? eq(grids.id, where.id) : eq(grids.slug, where.slug ?? ""))
    .limit(1)
  if (!grid) return null
  const [squareRows, playRows, quarterRows, payments, settlements, roster] = await Promise.all([
    db.select().from(squares).where(eq(squares.gridId, grid.id)),
    db.select().from(scoringPlays).where(eq(scoringPlays.gridId, grid.id)),
    db.select().from(quarterResults).where(eq(quarterResults.gridId, grid.id)),
    db.select().from(paymentReports).where(eq(paymentReports.gridId, grid.id)),
    db.select().from(playerSettlements).where(eq(playerSettlements.gridId, grid.id)),
    db.select({ id: boardPlayers.id, displayName: boardPlayers.displayName }).from(boardPlayers).where(eq(boardPlayers.gridId, grid.id)),
  ])
  return { grid, squareRows, playRows, quarterRows, payments, settlements, roster }
}
