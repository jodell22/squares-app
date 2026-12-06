import { and, eq, isNull } from "drizzle-orm"
import { ActionError } from "@/lib/action-error"
import { parseClaimSheetBody, pickRandomOpenSquare } from "@/lib/claim-sheet"
import { getDb } from "@/lib/db"
import { grids, squares } from "@/lib/db/schema"
import { claimSquare } from "@/lib/grid-actions"
import { joinPlayer, loginPlayer, playerFromToken } from "@/lib/players"

const TAKEN = "Someone just claimed that square."

async function listOpen(slug: string) {
  const db = getDb()
  const [grid] = await db.select({ id: grids.id }).from(grids).where(eq(grids.slug, slug)).limit(1)
  if (!grid) throw new ActionError("This board doesn't exist.", 404)
  return db
    .select({ row: squares.row, col: squares.col })
    .from(squares)
    .where(and(eq(squares.gridId, grid.id), isNull(squares.playerName)))
}

async function claimSpot(
  slug: string,
  token: string,
  row: number,
  col: number,
  password: string | null,
  icon: string | null,
) {
  const claimed = await claimSquare(slug, {
    row,
    col,
    token,
    icon,
    password: password ?? undefined,
  })
  return { ...claimed, row, col }
}

/**
 * One step from the claim sheet: reuse a session, or take a name and PIN, then claim
 * the tapped square or a random open one.
 */
export async function claimFromSheet(slug: string, input: unknown) {
  const parsed = parseClaimSheetBody(input)
  if (!parsed.ok) throw new ActionError(parsed.error)
  const value = parsed.value

  let token = value.token
  let player: { id: string; name: string } | null = null
  if (token) {
    const existing = await playerFromToken(slug, token)
    if (!existing) throw new ActionError("Join the board with your name and PIN first.", 401)
    player = { id: existing.id, name: existing.displayName }
  } else if (value.playerId) {
    const session = await loginPlayer(slug, {
      playerId: value.playerId,
      pin: value.pin ?? "",
      password: value.password ?? undefined,
    })
    token = session.token
    player = session.player
  } else {
    const session = await joinPlayer(slug, {
      name: value.name ?? "",
      pin: value.pin ?? "",
      password: value.password ?? undefined,
    })
    token = session.token
    player = session.player
  }

  if (!token || !player) throw new ActionError("Enter the name that should go on your squares.")

  if (!value.random) {
    const claimed = await claimSpot(slug, token, value.row ?? -1, value.col ?? -1, value.password, value.icon)
    return { ...claimed, token, player }
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const open = await listOpen(slug)
    const pick = pickRandomOpenSquare(open)
    if (!pick) throw new ActionError("Every square is taken.")
    try {
      const claimed = await claimSpot(slug, token, pick.row, pick.col, value.password, value.icon)
      return { ...claimed, token, player }
    } catch (error) {
      if (error instanceof ActionError && error.message === TAKEN && attempt < 4) continue
      throw error
    }
  }
  throw new ActionError("Every square is taken.")
}
