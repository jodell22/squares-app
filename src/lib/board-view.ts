import { teamPaint } from "./colors"
import type { GridRow, PaymentRow, PlayRow, QuarterRow, SettlementRow, SquareRow } from "./db/schema"
import { quarterLabel } from "./money"
import type { LiveSituation } from "./providers/types"
import { bucketById } from "./scoring/buckets"
import type { Bucket } from "./scoring/types"
import { projectLiveBoard } from "./scoring/winners"

export type SquareView = {
  id: string
  row: number
  col: number
  playerName: string | null
  playerIcon: string | null
  playerId: string | null
  paid: boolean
}

export type PlayView = {
  id: string
  period: number
  clockSeconds: number
  side: "home" | "away"
  bucketId: string
  bucketLabel: string
  text: string
  homeScore: number
  awayScore: number
}

export type QuarterView = {
  period: number
  label: string
  homeBucketId: string
  awayBucketId: string
  homeLabel: string
  awayLabel: string
  row: number | null
  col: number | null
  homeScore: number
  awayScore: number
  official: boolean
  source: string
  playerName: string | null
  playerIcon: string | null
}

export type BoardView = {
  id: string
  slug: string
  name: string
  rules: string
  league: string
  eventId: string
  gameName: string
  kickoffAt: string | null
  priceCents: number
  payouts: number[]
  hasPassword: boolean
  status: "open" | "locked" | "drawn"
  bucketPreset: string | null
  buckets: Bucket[]
  rowBucketIds: string[] | null
  colBucketIds: string[] | null
  home: { abbr: string; name: string; logo: string | null; score: number; linescores: number[]; color: string; text: string }
  away: { abbr: string; name: string; logo: string | null; score: number; linescores: number[]; color: string; text: string }
  game: { state: string; name: string; period: number; clock: string | null; detail: string | null }
  lastSyncedAt: string | null
  syncError: string | null
  squares: SquareView[]
  plays: PlayView[]
  quarters: QuarterView[]
  inPlay: { row: number; col: number; homeBucketId: string; awayBucketId: string; homeLabel: string; awayLabel: string } | null
  claimedCount: number
  paidCount: number
  free: boolean
  maxSquaresPerPlayer: number | null
  onlyPaidSquaresWin: boolean
  handles: { venmo: string | null; cashapp: string | null; paypal: string | null }
  situation: LiveSituation | null
  payments: { playerKey: string; playerName: string; method: string; payerHandle: string; status: string }[]
  settlements: { playerKey: string; payoutPaid: boolean; refundPaid: boolean }[]
  roster: { id: string; name: string }[]
}

function labelOf(buckets: Bucket[], id: string): string {
  return bucketById(buckets, id)?.shortLabel ?? id
}

export function toBoardView(
  grid: GridRow,
  squareRows: SquareRow[],
  playRows: PlayRow[],
  quarterRows: QuarterRow[],
  payments: PaymentRow[] = [],
  settlements: SettlementRow[] = [],
  roster: { id: string; displayName: string }[] = [],
): BoardView {
  const buckets = grid.buckets
  const squares: SquareView[] = squareRows
    .map((square) => ({
      id: square.id,
      row: square.row,
      col: square.col,
      playerName: square.playerName,
      playerIcon: square.playerIcon,
      playerId: square.playerId,
      paid: square.paid,
    }))
    .sort((a, b) => a.row - b.row || a.col - b.col)

  const squareAt = (row: number | null, col: number | null) =>
    row == null || col == null ? undefined : squares.find((square) => square.row === row && square.col === col)

  const quarters: QuarterView[] = [1, 2, 3, 4].map((period) => {
    const row = quarterRows.find((item) => item.period === period && item.official)
    const owner = row ? squareAt(row.row, row.col) : undefined
    return {
      period,
      label: quarterLabel(period),
      homeBucketId: row?.homeBucketId ?? "",
      awayBucketId: row?.awayBucketId ?? "",
      homeLabel: row ? labelOf(buckets, row.homeBucketId) : "",
      awayLabel: row ? labelOf(buckets, row.awayBucketId) : "",
      row: row?.row ?? null,
      col: row?.col ?? null,
      homeScore: row?.homeScore ?? 0,
      awayScore: row?.awayScore ?? 0,
      official: Boolean(row),
      source: row?.source ?? "auto",
      playerName: owner?.playerName ?? null,
      playerIcon: owner?.playerIcon ?? null,
    }
  })

  const homePaint = teamPaint(grid.homeColor, "#1d4ed8")
  const awayPaint = teamPaint(grid.awayColor, "#047857")
  const classified = playRows.map((play) => ({
    id: play.id,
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

  const projection = projectLiveBoard({
    plays: classified,
    buckets,
    status: { state: grid.gameState, name: grid.gameStatusName, period: grid.gamePeriod },
    rowBucketIds: grid.rowBucketIds,
    colBucketIds: grid.colBucketIds,
  })
  const inPlay: BoardView["inPlay"] = projection.current
    ? {
        row: projection.current.row ?? -1,
        col: projection.current.col ?? -1,
        homeBucketId: projection.current.homeBucketId,
        awayBucketId: projection.current.awayBucketId,
        homeLabel: labelOf(buckets, projection.current.homeBucketId),
        awayLabel: labelOf(buckets, projection.current.awayBucketId),
      }
    : null

  return {
    id: grid.id,
    slug: grid.slug,
    name: grid.name,
    rules: grid.rules,
    league: grid.league,
    eventId: grid.eventId,
    gameName: grid.gameName,
    kickoffAt: grid.kickoffAt ? grid.kickoffAt.toISOString() : null,
    priceCents: grid.priceCents,
    payouts: grid.payouts,
    hasPassword: Boolean(grid.passwordHash),
    status: (grid.status as BoardView["status"]) || "open",
    bucketPreset: grid.bucketPreset,
    buckets,
    rowBucketIds: grid.rowBucketIds,
    colBucketIds: grid.colBucketIds,
    home: {
      abbr: grid.homeAbbr,
      name: grid.homeName,
      logo: grid.homeLogo,
      score: grid.homeScore,
      linescores: grid.homeLinescores ?? [],
      color: homePaint.background,
      text: homePaint.text,
    },
    away: {
      abbr: grid.awayAbbr,
      name: grid.awayName,
      logo: grid.awayLogo,
      score: grid.awayScore,
      linescores: grid.awayLinescores ?? [],
      color: awayPaint.background,
      text: awayPaint.text,
    },
    game: {
      state: grid.gameState,
      name: grid.gameStatusName,
      period: grid.gamePeriod,
      clock: grid.gameClock,
      detail: grid.gameDetail,
    },
    lastSyncedAt: grid.lastSyncedAt ? grid.lastSyncedAt.toISOString() : null,
    syncError: grid.syncError,
    squares,
    plays: [...playRows]
      .sort((a, b) => a.sequence - b.sequence)
      .map((play) => ({
        id: play.id,
        period: play.period,
        clockSeconds: play.clockSeconds,
        side: play.side as "home" | "away",
        bucketId: play.bucketId,
        bucketLabel: labelOf(buckets, play.bucketId),
        text: play.text,
        homeScore: play.homeScore,
        awayScore: play.awayScore,
      })),
    quarters,
    inPlay,
    claimedCount: squares.filter((square) => square.playerName).length,
    paidCount: squares.filter((square) => square.paid).length,
    free: grid.priceCents <= 0,
    maxSquaresPerPlayer: grid.maxSquaresPerPlayer,
    onlyPaidSquaresWin: grid.onlyPaidSquaresWin,
    handles: { venmo: grid.venmoHandle, cashapp: grid.cashappHandle, paypal: grid.paypalHandle },
    situation: grid.liveSituation ?? null,
    payments: payments.map((payment) => ({
      playerKey: payment.playerKey,
      playerName: payment.playerName,
      method: payment.method,
      payerHandle: payment.payerHandle,
      status: payment.status,
    })),
    settlements: settlements.map((row) => ({
      playerKey: row.playerKey,
      payoutPaid: row.payoutPaid,
      refundPaid: row.refundPaid,
    })),
    roster: roster
      .map((player) => ({ id: player.id, name: player.displayName }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }
}
