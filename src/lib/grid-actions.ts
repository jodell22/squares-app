import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { getDb } from "./db"
import { grids, paymentReports, playerSettlements, quarterResults, scoringPlays, squares, users } from "./db/schema"
import { PLAYER_ICONS } from "./copy"
import { createId, cryptoRandomInt, slugify } from "./ids"
import { isSuperAdminEmail } from "./auth"
import { hashPassword, verifyPassword } from "./password"
import { getGameDataProvider } from "./providers"
import type { Bucket, League } from "./scoring/types"
import { bucketsForPreset, validateBuckets, type BucketPresetId } from "./scoring/buckets"
import { squareForBuckets, snapshotQuarters } from "./scoring/winners"
import { ActionError } from "./action-error"
import { maybeAutoLockAndDraw } from "./auto-lock"
import { playerFromToken, renamePlayer } from "./players"
import { applyProviderGame, remapDrawnSquares } from "./game-sync"

export { ActionError }

export async function userCount(): Promise<number> {
  const db = getDb()
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(users)
  return row?.count ?? 0
}

function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null
  const name = value.replace(/\s+/g, " ").trim()
  if (name.length < 1 || name.length > 32) return null
  return name
}

function parsePayouts(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length !== 4) return null
  const numbers = value.map((item) => Number(item))
  if (numbers.some((item) => !Number.isInteger(item) || item < 0 || item > 100)) return null
  if (numbers.reduce((sum, item) => sum + item, 0) !== 100) return null
  return numbers
}

function parseBuckets(value: unknown): Bucket[] | null {
  if (!Array.isArray(value) || value.length !== 10) return null
  return value as Bucket[]
}

export async function registerHost(input: { email: string; name: string; password: string }) {
  const email = input.email.trim().toLowerCase()
  const name = cleanName(input.name)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ActionError("Enter a real email.")
  if (!name) throw new ActionError("Enter your name.")
  if (input.password.length < 8) throw new ActionError("Use a password of at least 8 characters.")
  if ((await userCount()) > 0) throw new ActionError("A host account already exists. Sign in.", 403)
  const db = getDb()
  const id = createId()
  await db.insert(users).values({
    id,
    email,
    name,
    passwordHash: await hashPassword(input.password),
    role: "host",
  })
  return id
}

export async function loginHost(email: string, password: string) {
  const db = getDb()
  const [user] = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase())).limit(1)
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    throw new ActionError("That email and password don't match.", 401)
  }
  return user
}

export async function userCanManageBoard(userId: string, ownerId: string): Promise<boolean> {
  if (userId === ownerId) return true
  const db = getDb()
  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1)
  return isSuperAdminEmail(user?.email)
}

export async function ownedGrid(userId: string, gridId: string) {
  const db = getDb()
  const [grid] = await db.select().from(grids).where(eq(grids.id, gridId)).limit(1)
  if (!grid) throw new ActionError("That board doesn't exist.", 404)
  if (!(await userCanManageBoard(userId, grid.hostId))) {
    throw new ActionError("This board belongs to someone else. Open the share link to play. Only the owner can change it.", 403)
  }
  return grid
}

export async function listBoardsForUser(user: { id: string; email: string }) {
  const db = getDb()
  const order = desc(grids.createdAt)
  if (isSuperAdminEmail(user.email)) return db.select().from(grids).orderBy(order)
  return db.select().from(grids).where(eq(grids.hostId, user.id)).orderBy(order)
}

export async function createGrid(
  hostId: string,
  input: {
    name: string
    rules: string
    league: string
    eventId: string
    priceDollars: number
    payouts: unknown
    password?: string
    buckets?: unknown
    bucketPreset?: string
  },
  options?: { game?: import("./providers/types").ProviderGame },
) {
  const name = input.name.trim()
  if (name.length < 2 || name.length > 80) throw new ActionError("Give the board a name.")
  const rules = input.rules.trim()
  if (rules.length < 8 || rules.length > 4000) throw new ActionError("Add the house rules.")
  if (input.league !== "nfl" && input.league !== "college-football") throw new ActionError("Pick NFL or college.")
  if (!input.eventId) throw new ActionError("Pick a game.")
  const payouts = parsePayouts(input.payouts)
  if (!payouts) throw new ActionError("The four payouts have to be whole numbers that add up to 100.")
  const price = Number(input.priceDollars)
  if (!Number.isFinite(price) || price < 0 || price > 500) throw new ActionError("Price per square should be between $0 and $500.")
  const preset = input.bucketPreset === "classic" || input.bucketPreset === "tuned" ? input.bucketPreset : "tuned"
  const buckets = input.buckets ? parseBuckets(input.buckets) : bucketsForPreset(preset as BucketPresetId)
  if (!buckets) throw new ActionError("The bucket set needs 10 kinds of score.")
  const bucketError = validateBuckets(buckets)
  if (bucketError) throw new ActionError(bucketError)
  const game = options?.game ?? (await getGameDataProvider().getGame(input.league as League, input.eventId))
  const password = input.password?.trim()
  const db = getDb()
  const id = createId()
  const slug = slugify(name)
  await db.insert(grids).values({
    id,
    slug,
    hostId,
    name,
    rules,
    league: input.league,
    eventId: game.eventId,
    gameName: game.name,
    kickoffAt: game.start ? new Date(game.start) : null,
    homeTeamId: game.home.id,
    awayTeamId: game.away.id,
    homeAbbr: game.home.abbreviation,
    awayAbbr: game.away.abbreviation,
    homeName: game.home.displayName,
    awayName: game.away.displayName,
    homeLogo: game.home.logo,
    awayLogo: game.away.logo,
    homeColor: game.home.color ?? null,
    homeAltColor: game.home.alternateColor ?? null,
    awayColor: game.away.color ?? null,
    awayAltColor: game.away.alternateColor ?? null,
    liveSituation: game.situation ?? null,
    priceCents: Math.round(price * 100),
    payouts,
    passwordHash: password ? await hashPassword(password) : null,
    status: "open",
    bucketPreset: preset,
    buckets,
    homeScore: game.home.score,
    awayScore: game.away.score,
    homeLinescores: game.home.linescores,
    awayLinescores: game.away.linescores,
    gameState: game.status.state,
    gameStatusName: game.status.name,
    gamePeriod: game.status.period,
    gameClock: game.status.clock,
    gameDetail: game.status.detail,
  })
  await db.insert(squares).values(
    Array.from({ length: 100 }, (_, index) => ({
      id: createId(),
      gridId: id,
      row: Math.floor(index / 10),
      col: index % 10,
    })),
  )
  await applyProviderGame(id, game)
  return { id, slug }
}

export async function updateGrid(
  hostId: string,
  gridId: string,
  input: { rules?: string; buckets?: unknown; bucketPreset?: string | null },
) {
  const grid = await ownedGrid(hostId, gridId)
  const patch: Partial<typeof grids.$inferInsert> = {}
  if (typeof input.rules === "string") {
    const rules = input.rules.trim()
    if (rules.length < 8 || rules.length > 4000) throw new ActionError("Rules need a little more detail.")
    patch.rules = rules
  }
  if (input.buckets) {
    if (grid.status === "drawn" || grid.rowBucketIds) throw new ActionError("The headers are already drawn.")
    const buckets = parseBuckets(input.buckets)
    if (!buckets) throw new ActionError("The bucket set needs 10 kinds of score.")
    const bucketError = validateBuckets(buckets)
    if (bucketError) throw new ActionError(bucketError)
    patch.buckets = buckets
    patch.bucketPreset = input.bucketPreset === "classic" || input.bucketPreset === "tuned" ? input.bucketPreset : "custom"
  }
  if (!Object.keys(patch).length) return
  const db = getDb()
  await db.update(grids).set(patch).where(eq(grids.id, gridId))
}

export async function lockGrid(hostId: string, gridId: string) {
  const grid = await ownedGrid(hostId, gridId)
  if (grid.status !== "open") throw new ActionError("This board is already locked.")
  const db = getDb()
  await db.update(grids).set({ status: "locked" }).where(eq(grids.id, gridId))
}

export async function unlockGrid(hostId: string, gridId: string) {
  const grid = await ownedGrid(hostId, gridId)
  if (grid.status !== "locked" || grid.rowBucketIds) throw new ActionError("You can only reopen a board before the draw.")
  const db = getDb()
  await db.update(grids).set({ status: "open" }).where(eq(grids.id, gridId))
}

export async function drawGrid(hostId: string, gridId: string) {
  const grid = await ownedGrid(hostId, gridId)
  if (grid.status === "open") throw new ActionError("Lock the board before you draw.")
  if (grid.rowBucketIds || grid.status === "drawn") throw new ActionError("The headers are already drawn.")
  const ids = grid.buckets.map((bucket) => bucket.id)
  const rowBucketIds = shuffle(ids)
  const colBucketIds = shuffle(ids)
  const db = getDb()
  await db
    .update(grids)
    .set({ status: "drawn", rowBucketIds, colBucketIds, drawnAt: new Date() })
    .where(eq(grids.id, gridId))
  await remapDrawnSquares(gridId)
}

function shuffle(ids: string[]): string[] {
  const copy = [...ids]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export async function deleteGrid(hostId: string, gridId: string) {
  await ownedGrid(hostId, gridId)
  const db = getDb()
  await db.delete(grids).where(eq(grids.id, gridId))
}

export async function setSquarePaid(hostId: string, gridId: string, squareId: string, paid: boolean) {
  await ownedGrid(hostId, gridId)
  const db = getDb()
  const [square] = await db
    .update(squares)
    .set({ paid })
    .where(and(eq(squares.id, squareId), eq(squares.gridId, gridId)))
    .returning()
  if (!square) throw new ActionError("Square not found.", 404)
}

export async function markClaimedPaid(hostId: string, gridId: string) {
  await ownedGrid(hostId, gridId)
  const db = getDb()
  await db
    .update(squares)
    .set({ paid: true })
    .where(and(eq(squares.gridId, gridId), sql`${squares.playerName} is not null`))
}

export async function setManualQuarter(
  hostId: string,
  gridId: string,
  input: { period: number; awayBucketId?: string; homeBucketId?: string; reset?: boolean },
) {
  const grid = await ownedGrid(hostId, gridId)
  if (![1, 2, 3, 4].includes(input.period)) throw new ActionError("Pick a quarter.")
  const db = getDb()
  if (input.reset) {
    await db.delete(quarterResults).where(and(eq(quarterResults.gridId, gridId), eq(quarterResults.period, input.period)))
    const plays = await db.select().from(scoringPlays).where(eq(scoringPlays.gridId, gridId))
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
    const snap = snapshotQuarters(classified, grid.buckets).find((item) => item.period === input.period)
    const official =
      grid.gameState === "post" ||
      (input.period < 4 && grid.gamePeriod > input.period) ||
      (input.period === 2 && grid.gameStatusName === "STATUS_HALFTIME")
    if (snap && official && grid.rowBucketIds && grid.colBucketIds) {
      const spot = squareForBuckets(snap.awayBucketId, snap.homeBucketId, grid.rowBucketIds, grid.colBucketIds)
      await db.insert(quarterResults).values({
        id: createId(),
        gridId,
        period: input.period,
        homeBucketId: snap.homeBucketId,
        awayBucketId: snap.awayBucketId,
        row: spot?.row ?? null,
        col: spot?.col ?? null,
        homeScore: snap.homeScore,
        awayScore: snap.awayScore,
        official: true,
        source: "auto",
      })
    }
    return
  }
  if (!grid.rowBucketIds || !grid.colBucketIds) throw new ActionError("Draw the headers before correcting a winner.")
  const away = grid.buckets.find((bucket) => bucket.id === input.awayBucketId)
  const home = grid.buckets.find((bucket) => bucket.id === input.homeBucketId)
  if (!away || !home) throw new ActionError("Pick both teams' kinds of score.")
  const spot = squareForBuckets(away.id, home.id, grid.rowBucketIds, grid.colBucketIds)
  const values = {
    homeBucketId: home.id,
    awayBucketId: away.id,
    row: spot?.row ?? null,
    col: spot?.col ?? null,
    homeScore: grid.homeScore,
    awayScore: grid.awayScore,
    official: true,
    source: "manual" as const,
  }
  await db
    .insert(quarterResults)
    .values({ id: createId(), gridId, period: input.period, ...values })
    .onConflictDoUpdate({ target: [quarterResults.gridId, quarterResults.period], set: values })
}

export async function claimSquare(
  slug: string,
  input: { row: number; col: number; token: string; icon?: string | null; password?: string },
) {
  if (input.row < 0 || input.row > 9 || input.col < 0 || input.col > 9) throw new ActionError("That square isn't on the board.")
  const player = await playerFromToken(slug, input.token)
  if (!player) throw new ActionError("Join the board with your name and PIN first.", 401)
  const icon = input.icon && (PLAYER_ICONS as readonly string[]).includes(input.icon) ? input.icon : null
  const db = getDb()
  const claimed = await db.transaction(async (tx) => {
    const [grid] = await tx.select().from(grids).where(eq(grids.slug, slug)).limit(1)
    if (!grid) throw new ActionError("This board doesn't exist.", 404)
    if (grid.status !== "open") throw new ActionError("The host has locked this board.")
    if (grid.passwordHash) {
      const ok = await verifyPassword(input.password ?? "", grid.passwordHash)
      if (!ok) throw new ActionError("That board password doesn't match.", 401)
    }
    const taken = await tx.select({ id: squares.id }).from(squares).where(and(eq(squares.gridId, grid.id), eq(squares.playerId, player.id)))
    if (grid.maxSquaresPerPlayer && taken.length >= grid.maxSquaresPerPlayer) {
      throw new ActionError(`The host capped this board at ${grid.maxSquaresPerPlayer} squares per person.`, 409)
    }
    const [square] = await tx
      .update(squares)
      .set({ playerName: player.displayName, playerIcon: icon, playerId: player.id, claimedAt: new Date() })
      .where(and(eq(squares.gridId, grid.id), eq(squares.row, input.row), eq(squares.col, input.col), isNull(squares.playerName)))
      .returning()
    if (!square) throw new ActionError("Someone just claimed that square.")
    return { squareId: square.id, name: player.displayName, playerId: player.id }
  })
  const [grid] = await db.select({ id: grids.id }).from(grids).where(eq(grids.slug, slug)).limit(1)
  if (grid) await maybeAutoLockAndDraw(grid.id)
  return claimed
}

export async function releaseSquare(slug: string, input: { row: number; col: number; token: string }) {
  const player = await playerFromToken(slug, input.token)
  if (!player) throw new ActionError("Join the board with your name and PIN first.", 401)
  const db = getDb()
  const [grid] = await db.select().from(grids).where(eq(grids.slug, slug)).limit(1)
  if (!grid) throw new ActionError("This board doesn't exist.", 404)
  if (grid.status !== "open") throw new ActionError("The board is locked, so squares stay put.")
  const [square] = await db
    .update(squares)
    .set({ playerName: null, playerIcon: null, playerId: null, claimToken: null, paid: false, claimedAt: null })
    .where(and(eq(squares.gridId, grid.id), eq(squares.row, input.row), eq(squares.col, input.col), eq(squares.playerId, player.id)))
    .returning()
  if (!square) throw new ActionError("That square isn't yours to release.")
  return { ok: true }
}

export async function editSquare(
  userId: string,
  gridId: string,
  squareId: string,
  input: { name?: string | null; paid?: boolean; clear?: boolean },
) {
  await ownedGrid(userId, gridId)
  const db = getDb()
  if (input.clear) {
    const [square] = await db
      .update(squares)
      .set({ playerName: null, playerIcon: null, playerId: null, claimToken: null, paid: false, claimedAt: null })
      .where(and(eq(squares.id, squareId), eq(squares.gridId, gridId)))
      .returning()
    if (!square) throw new ActionError("Square not found.", 404)
    return
  }
  const [current] = await db.select().from(squares).where(and(eq(squares.id, squareId), eq(squares.gridId, gridId))).limit(1)
  if (!current) throw new ActionError("Square not found.", 404)
  if (typeof input.name === "string" && current.playerId) {
    await renamePlayer(async () => {}, gridId, current.playerId, input.name)
    if (typeof input.paid !== "boolean") return
  }
  const patch: Partial<typeof squares.$inferInsert> = {}
  if (typeof input.paid === "boolean") patch.paid = input.paid
  if (typeof input.name === "string" && !current.playerId) {
    const name = cleanName(input.name)
    if (!name) throw new ActionError("Enter a name.")
    patch.playerName = name
  }
  const [square] = await db
    .update(squares)
    .set(patch)
    .where(and(eq(squares.id, squareId), eq(squares.gridId, gridId)))
    .returning()
  if (!square) throw new ActionError("Square not found.", 404)
}

export async function updateBoardSettings(
  userId: string,
  gridId: string,
  input: { venmo?: string | null; cashapp?: string | null; paypal?: string | null; maxSquares?: number | null; onlyPaidSquaresWin?: boolean },
) {
  await ownedGrid(userId, gridId)
  const max = input.maxSquares == null || input.maxSquares === 0 ? null : Number(input.maxSquares)
  if (max != null && (!Number.isInteger(max) || max < 1 || max > 100)) throw new ActionError("Max squares should be blank or from 1 to 100.")
  const db = getDb()
  await db
    .update(grids)
    .set({
      venmoHandle: cleanHandle(input.venmo),
      cashappHandle: cleanHandle(input.cashapp),
      paypalHandle: cleanHandle(input.paypal),
      maxSquaresPerPlayer: max,
      onlyPaidSquaresWin: Boolean(input.onlyPaidSquaresWin),
    })
    .where(eq(grids.id, gridId))
}

function cleanHandle(value: string | null | undefined) {
  const handle = value?.trim().replace(/^[@$]/, "")
  return handle ? handle : null
}

export async function reportPayment(slug: string, input: { token: string; method: string; handle?: string }) {
  const player = await playerFromToken(slug, input.token)
  if (!player) throw new ActionError("Join the board with your name and PIN first.", 401)
  if (!["venmo", "cashapp", "paypal", "cash"].includes(input.method)) throw new ActionError("Pick Venmo, Cash App, PayPal, or cash.")
  const handle = input.method === "cash" ? "cash" : cleanHandle(input.handle)
  if (!handle) throw new ActionError("Enter the handle you paid from.")
  const db = getDb()
  const [grid] = await db.select().from(grids).where(eq(grids.slug, slug)).limit(1)
  if (!grid) throw new ActionError("This board doesn't exist.", 404)
  if (grid.priceCents <= 0) throw new ActionError("This board is free.")
  await db
    .insert(paymentReports)
    .values({
      id: createId(),
      gridId: grid.id,
      playerKey: player.id,
      playerId: player.id,
      playerName: player.displayName,
      method: input.method,
      payerHandle: handle,
      status: "pending",
    })
    .onConflictDoUpdate({
      target: [paymentReports.gridId, paymentReports.playerKey],
      set: { playerId: player.id, playerName: player.displayName, method: input.method, payerHandle: handle, status: "pending" },
    })
  return { ok: true }
}

export async function setPaymentStatus(userId: string, gridId: string, playerKey: string, confirmed: boolean) {
  await ownedGrid(userId, gridId)
  const db = getDb()
  await db
    .update(paymentReports)
    .set({ status: confirmed ? "confirmed" : "pending" })
    .where(and(eq(paymentReports.gridId, gridId), eq(paymentReports.playerKey, playerKey)))
}

export async function setSettlementFlag(userId: string, gridId: string, playerKey: string, kind: "payout" | "refund", value: boolean) {
  await ownedGrid(userId, gridId)
  const db = getDb()
  const patch = kind === "payout" ? { payoutPaid: value } : { refundPaid: value }
  await db
    .insert(playerSettlements)
    .values({ id: createId(), gridId, playerKey, payoutPaid: kind === "payout" ? value : false, refundPaid: kind === "refund" ? value : false })
    .onConflictDoUpdate({ target: [playerSettlements.gridId, playerSettlements.playerKey], set: patch })
}
