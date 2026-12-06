import { isFourDigitPin, normalizePlayerName } from "@/lib/player-name"

export const CLAIM_SHEET_TITLE = "Claim this square?"
export const RETURNING_PLAYER_LABEL = "I already have a name"
export const RANDOM_SQUARE_LABEL = "Pick a random open square"

export type ClaimSheetMode = "new" | "returning" | "ready"

export function claimAsLabel(name: string): string {
  const clean = name.trim().replace(/\s+/g, " ")
  return clean ? `Claim as ${clean}` : "Claim as"
}

export type OpenSquare = {
  row: number
  col: number
  playerName?: string | null
}

/** Pick one unclaimed square. `random` returns a number in [0, 1). */
export function pickRandomOpenSquare<T extends OpenSquare>(squares: T[], random: () => number = Math.random): T | null {
  const open = squares.filter((square) => !square.playerName)
  if (!open.length) return null
  const index = Math.min(open.length - 1, Math.floor(random() * open.length))
  return open[index] ?? null
}

export type ParsedClaimSheet = {
  random: boolean
  row: number | null
  col: number | null
  token: string | null
  name: string | null
  pin: string | null
  playerId: string | null
  password: string | null
  icon: string | null
}

export function parseClaimSheetBody(input: unknown): { ok: true; value: ParsedClaimSheet } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Enter the name that should go on your squares." }
  const body = input as Record<string, unknown>
  const random = body.random === true
  const row = typeof body.row === "number" ? body.row : Number.NaN
  const col = typeof body.col === "number" ? body.col : Number.NaN
  if (!random && (!Number.isInteger(row) || row < 0 || row > 9 || !Number.isInteger(col) || col < 0 || col > 9)) {
    return { ok: false, error: "Pick a square on the board." }
  }
  const token = typeof body.token === "string" && body.token.trim() ? body.token.trim() : null
  const name = typeof body.name === "string" ? body.name : null
  const pin = typeof body.pin === "string" ? body.pin : null
  const playerId = typeof body.playerId === "string" && body.playerId.trim() ? body.playerId.trim() : null
  const password = typeof body.password === "string" ? body.password : null
  const icon = typeof body.icon === "string" ? body.icon : null
  if (!token) {
    if (!pin || !isFourDigitPin(pin)) return { ok: false, error: "The PIN needs to be 4 digits." }
    if (playerId) {
      /* returning player: id + PIN */
    } else if (!name || !normalizePlayerName(name)) {
      return { ok: false, error: "Enter the name that should go on your squares." }
    }
  }
  return {
    ok: true,
    value: {
      random,
      row: random ? null : row,
      col: random ? null : col,
      token,
      name,
      pin,
      playerId: token ? null : playerId,
      password,
      icon,
    },
  }
}

/** Cell size in px. Fit uses the measured width. 100% and 125% stay at least 44px. */
export function boardCellSize(zoom: "fit" | "75" | "100" | "125", fitCell: number): number {
  if (zoom === "fit") return fitCell
  if (zoom === "75") return 33
  if (zoom === "100") return 44
  return 55
}
