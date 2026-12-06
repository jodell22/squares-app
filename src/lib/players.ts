import { createHash, randomBytes } from "node:crypto"
import { and, eq, sql } from "drizzle-orm"
import { getDb } from "./db"
import { boardPlayers, grids, paymentReports, playerSessions, playerSettlements, squares } from "./db/schema"
import { ActionError } from "./action-error"
import { createId } from "./ids"
import { hashPassword, verifyPassword } from "./password"
import { isFourDigitPin, normalizePlayerName } from "./player-name"

export { isFourDigitPin, normalizePlayerName }

export const NAME_TAKEN = "That name's taken – if it's you, pick it from the list and enter your PIN; otherwise add a last initial."
const LOCK_MINUTES = 10
const MAX_PIN_TRIES = 5

export function nextPinFailure(attempts: number): { attempts: number; locked: boolean } {
  const next = attempts + 1
  return { attempts: next, locked: next >= MAX_PIN_TRIES }
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

function newToken(): string {
  return randomBytes(24).toString("hex")
}

async function gridBySlug(slug: string) {
  const db = getDb()
  const [grid] = await db.select().from(grids).where(eq(grids.slug, slug)).limit(1)
  if (!grid) throw new ActionError("This board doesn't exist.", 404)
  return grid
}

async function requireBoardPassword(grid: { passwordHash: string | null }, password?: string) {
  if (!grid.passwordHash) return
  const ok = await verifyPassword(password ?? "", grid.passwordHash)
  if (!ok) throw new ActionError("That board password doesn't match.", 401)
}

export async function playerFromToken(slug: string, token: string | null | undefined) {
  if (!token) return null
  const db = getDb()
  const [row] = await db
    .select({ player: boardPlayers, gridId: grids.id, slug: grids.slug })
    .from(playerSessions)
    .innerJoin(boardPlayers, eq(boardPlayers.id, playerSessions.playerId))
    .innerJoin(grids, eq(grids.id, boardPlayers.gridId))
    .where(and(eq(playerSessions.tokenHash, tokenHash(token)), eq(grids.slug, slug)))
    .limit(1)
  if (!row) return null
  return row.player
}

async function issueSession(playerId: string) {
  const token = newToken()
  const db = getDb()
  await db.insert(playerSessions).values({ tokenHash: tokenHash(token), playerId })
  return token
}

export async function joinPlayer(slug: string, input: { name: string; pin: string; password?: string }) {
  const name = normalizePlayerName(input.name)
  if (!name) throw new ActionError("Enter the name that should go on your squares.")
  if (!isFourDigitPin(input.pin)) throw new ActionError("The PIN needs to be 4 digits.")
  const grid = await gridBySlug(slug)
  await requireBoardPassword(grid, input.password)
  const db = getDb()
  const existing = await db.select().from(boardPlayers).where(eq(boardPlayers.gridId, grid.id))
  if (existing.some((player) => player.displayName.trim().replace(/\s+/g, " ").toLowerCase() === name.toLowerCase())) {
    throw new ActionError(NAME_TAKEN, 409)
  }
  const id = createId()
  await db.insert(boardPlayers).values({
    id,
    gridId: grid.id,
    displayName: name,
    pinHash: await hashPassword(input.pin),
  })
  const token = await issueSession(id)
  return { token, player: { id, name } }
}

export async function loginPlayer(slug: string, input: { playerId: string; pin: string; password?: string }) {
  if (!isFourDigitPin(input.pin)) throw new ActionError("The PIN needs to be 4 digits.")
  const grid = await gridBySlug(slug)
  await requireBoardPassword(grid, input.password)
  const db = getDb()
  const [player] = await db
    .select()
    .from(boardPlayers)
    .where(and(eq(boardPlayers.id, input.playerId), eq(boardPlayers.gridId, grid.id)))
    .limit(1)
  if (!player) throw new ActionError("Pick a name from this board.", 404)
  if (player.pinLockedUntil && player.pinLockedUntil.getTime() > Date.now()) {
    throw new ActionError("Too many wrong PINs. Try again in a few minutes.", 429)
  }
  if (!player.pinHash) throw new ActionError("This name doesn't have a PIN yet. Ask the host to set one.", 409)
  const ok = await verifyPassword(input.pin, player.pinHash)
  if (!ok) {
    const failure = nextPinFailure(player.pinAttempts)
    await db
      .update(boardPlayers)
      .set({
        pinAttempts: failure.locked ? 0 : failure.attempts,
        pinLockedUntil: failure.locked ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000) : null,
      })
      .where(eq(boardPlayers.id, player.id))
    if (failure.locked) throw new ActionError("Too many wrong PINs. Try again in a few minutes.", 429)
    throw new ActionError(`That PIN doesn't match. ${MAX_PIN_TRIES - failure.attempts} tries left.`, 401)
  }
  await db.update(boardPlayers).set({ pinAttempts: 0, pinLockedUntil: null }).where(eq(boardPlayers.id, player.id))
  const token = await issueSession(player.id)
  return { token, player: { id: player.id, name: player.displayName } }
}

export async function sessionPlayer(slug: string, token: string) {
  const player = await playerFromToken(slug, token)
  if (!player) throw new ActionError("Sign in with your name and PIN.", 401)
  return { id: player.id, name: player.displayName }
}

export async function renamePlayer(userCan: () => Promise<unknown>, gridId: string, playerId: string, nameInput: string) {
  await userCan()
  const name = normalizePlayerName(nameInput)
  if (!name) throw new ActionError("Enter a name.")
  const db = getDb()
  const [player] = await db.select().from(boardPlayers).where(and(eq(boardPlayers.id, playerId), eq(boardPlayers.gridId, gridId))).limit(1)
  if (!player) throw new ActionError("That player isn't on this board.", 404)
  const clash = await db
    .select({ id: boardPlayers.id })
    .from(boardPlayers)
    .where(and(eq(boardPlayers.gridId, gridId), sql`lower(btrim(display_name)) = ${name.toLowerCase()}`))
  if (clash.some((row) => row.id !== playerId)) throw new ActionError(NAME_TAKEN, 409)
  await db.update(boardPlayers).set({ displayName: name }).where(eq(boardPlayers.id, playerId))
  await db.update(squares).set({ playerName: name }).where(and(eq(squares.gridId, gridId), eq(squares.playerId, playerId)))
  await db.update(paymentReports).set({ playerName: name }).where(and(eq(paymentReports.gridId, gridId), eq(paymentReports.playerId, playerId)))
}

export async function resetPlayerPin(userCan: () => Promise<unknown>, gridId: string, playerId: string, pin: string) {
  await userCan()
  if (!isFourDigitPin(pin)) throw new ActionError("The PIN needs to be 4 digits.")
  const db = getDb()
  const [player] = await db
    .update(boardPlayers)
    .set({ pinHash: await hashPassword(pin), pinAttempts: 0, pinLockedUntil: null })
    .where(and(eq(boardPlayers.id, playerId), eq(boardPlayers.gridId, gridId)))
    .returning({ id: boardPlayers.id })
  if (!player) throw new ActionError("That player isn't on this board.", 404)
}

export async function mergePlayers(userCan: () => Promise<unknown>, gridId: string, fromId: string, intoId: string) {
  await userCan()
  if (fromId === intoId) throw new ActionError("Pick two different players.")
  const db = getDb()
  const rows = await db.select().from(boardPlayers).where(eq(boardPlayers.gridId, gridId))
  const from = rows.find((row) => row.id === fromId)
  const into = rows.find((row) => row.id === intoId)
  if (!from || !into) throw new ActionError("That player isn't on this board.", 404)
  await db.update(squares).set({ playerId: into.id, playerName: into.displayName }).where(and(eq(squares.gridId, gridId), eq(squares.playerId, from.id)))
  const [kept] = await db.select().from(paymentReports).where(and(eq(paymentReports.gridId, gridId), eq(paymentReports.playerId, into.id))).limit(1)
  if (kept) {
    await db.delete(paymentReports).where(and(eq(paymentReports.gridId, gridId), eq(paymentReports.playerId, from.id)))
  } else {
    await db
      .update(paymentReports)
      .set({ playerId: into.id, playerKey: into.id, playerName: into.displayName })
      .where(and(eq(paymentReports.gridId, gridId), eq(paymentReports.playerId, from.id)))
  }
  const [keptSettlement] = await db
    .select()
    .from(playerSettlements)
    .where(and(eq(playerSettlements.gridId, gridId), eq(playerSettlements.playerKey, into.id)))
    .limit(1)
  if (keptSettlement) {
    await db.delete(playerSettlements).where(and(eq(playerSettlements.gridId, gridId), eq(playerSettlements.playerKey, from.id)))
  } else {
    await db.update(playerSettlements).set({ playerKey: into.id }).where(and(eq(playerSettlements.gridId, gridId), eq(playerSettlements.playerKey, from.id)))
  }
  await db.update(playerSessions).set({ playerId: into.id }).where(eq(playerSessions.playerId, from.id))
  await db.delete(boardPlayers).where(eq(boardPlayers.id, from.id))
}

export async function listPlayersForHost(gridId: string) {
  const db = getDb()
  const rows = await db.select().from(boardPlayers).where(eq(boardPlayers.gridId, gridId))
  const counts = await db
    .select({ playerId: squares.playerId, count: sql<number>`count(*)::int` })
    .from(squares)
    .where(and(eq(squares.gridId, gridId), sql`${squares.playerId} is not null`))
    .groupBy(squares.playerId)
  const countOf = new Map(counts.map((row) => [row.playerId, row.count]))
  return rows
    .map((row) => ({
      id: row.id,
      name: row.displayName,
      hasPin: Boolean(row.pinHash),
      squares: countOf.get(row.id) ?? 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
