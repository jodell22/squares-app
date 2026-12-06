export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100)
}

export function payoutCents(priceCents: number, count: number, percents: number[]): number[] {
  return splitPot(priceCents * count, percents)
}

/** Split a pot by percents. The last quarter absorbs rounding so the slices add up to the pot. */
export function splitPot(potCents: number, percents: number[]): number[] {
  if (percents.length === 0) return []
  if (potCents <= 0) return percents.map(() => 0)
  const slices = percents.map((percent) => Math.floor((potCents * percent) / 100))
  const used = slices.reduce((sum, value) => sum + value, 0)
  slices[slices.length - 1] += potCents - used
  return slices
}

export function playerKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase()
}

export type Stake = {
  name: string | null
  playerId?: string | null
  paid: boolean
  row: number
  col: number
}

export type QuarterStake = {
  period: number
  official: boolean
  row: number | null
  col: number | null
}

export type QuarterPurse = {
  period: number
  label: string
  baseCents: number
  rolledInCents: number
  purseCents: number
  winnerName: string | null
  awarded: boolean
}

export type PlayerEarnings = {
  name: string
  key: string
  cents: number
  quarters: { period: number; label: string; cents: number }[]
}

export type PlayerRefund = {
  name: string
  key: string
  squares: number
  paidSquares: number
  paidCents: number
  refundCents: number
}

export type Settlement = {
  free: boolean
  potCents: number
  quarters: QuarterPurse[]
  earnings: PlayerEarnings[]
  refundMode: boolean
  unawardedCents: number
  refunds: PlayerRefund[]
}

function displayName(name: string): string {
  return name.trim().replace(/\s+/g, " ")
}

function stakeKey(square: Stake): string {
  return square.playerId || playerKey(square.name || "")
}

function winningSquare(quarter: QuarterStake, squares: Stake[], onlyPaidSquaresWin: boolean): Stake | null {
  if (!quarter.official || quarter.row == null || quarter.col == null) return null
  const square = squares.find((item) => item.row === quarter.row && item.col === quarter.col)
  if (!square?.name) return null
  if (onlyPaidSquaresWin && !square.paid) return null
  return square
}

/**
 * Quarter purses come from money marked paid. A quarter with no eligible winner
 * rolls its whole purse into the next quarter. If the final also has no winner,
 * the unawarded money is refunded in proportion to squares paid.
 */
export function settleBoard(input: {
  priceCents: number
  payouts: number[]
  squares: Stake[]
  quarters: QuarterStake[]
  onlyPaidSquaresWin?: boolean
}): Settlement {
  const onlyPaid = Boolean(input.onlyPaidSquaresWin)
  const free = input.priceCents <= 0
  const paidSquares = input.squares.filter((square) => square.name && square.paid)
  const potCents = free ? 0 : paidSquares.length * input.priceCents
  const bases = splitPot(potCents, input.payouts)
  let carry = 0
  let waiting = false
  const winnerKeys = new Map<number, string>()
  const quarters: QuarterPurse[] = [1, 2, 3, 4].map((period, index) => {
    const baseCents = bases[index] ?? 0
    const rolledInCents = waiting ? 0 : carry
    const purseCents = baseCents + rolledInCents
    const source = input.quarters.find((quarter) => quarter.period === period)
    if (!source?.official) {
      waiting = true
      return {
        period,
        label: quarterLabel(period),
        baseCents,
        rolledInCents,
        purseCents,
        winnerName: null,
        awarded: false,
      }
    }
    const winner = winningSquare(source, input.squares, onlyPaid)
    const winnerName = winner?.name ? displayName(winner.name) : null
    const awarded = Boolean(winnerName) && purseCents > 0
    if (awarded && winner) winnerKeys.set(period, stakeKey(winner))
    carry = awarded ? 0 : purseCents
    return {
      period,
      label: quarterLabel(period),
      baseCents,
      rolledInCents,
      purseCents,
      winnerName,
      awarded,
    }
  })
  const earningsMap = new Map<string, PlayerEarnings>()
  for (const quarter of quarters) {
    if (!quarter.awarded || !quarter.winnerName) continue
    const key = winnerKeys.get(quarter.period) || playerKey(quarter.winnerName)
    const current = earningsMap.get(key) ?? { name: quarter.winnerName, key, cents: 0, quarters: [] }
    current.cents += quarter.purseCents
    current.quarters.push({ period: quarter.period, label: quarter.label, cents: quarter.purseCents })
    earningsMap.set(key, current)
  }
  const final = quarters[3]
  const refundMode = Boolean(final && !final.awarded && carry > 0)
  const unawardedCents = refundMode ? carry : 0
  const refunds: PlayerRefund[] = []
  if (refundMode && !free) {
    const groups = new Map<string, { name: string; squares: number; paidSquares: number }>()
    for (const square of input.squares) {
      if (!square.name) continue
      const key = stakeKey(square)
      const group = groups.get(key) ?? { name: displayName(square.name), squares: 0, paidSquares: 0 }
      group.squares += 1
      if (square.paid) group.paidSquares += 1
      groups.set(key, group)
    }
    const totalPaid = [...groups.values()].reduce((sum, group) => sum + group.paidSquares, 0)
    if (totalPaid > 0) {
      let assigned = 0
      const entries = [...groups.entries()]
      entries.forEach(([key, group], index) => {
        const isLast = index === entries.length - 1
        const refundCents = isLast ? unawardedCents - assigned : Math.floor((unawardedCents * group.paidSquares) / totalPaid)
        assigned += refundCents
        refunds.push({
          name: group.name,
          key,
          squares: group.squares,
          paidSquares: group.paidSquares,
          paidCents: group.paidSquares * input.priceCents,
          refundCents,
        })
      })
    }
  }
  return {
    free,
    potCents,
    quarters,
    earnings: [...earningsMap.values()].sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name)),
    refundMode,
    unawardedCents,
    refunds,
  }
}

export function autoCloseDue(input: { claimed: number; kickoffAt: number | null; now: number; capacity?: number }): boolean {
  if (input.claimed >= (input.capacity ?? 100)) return true
  if (input.kickoffAt != null && input.kickoffAt - input.now <= 5 * 60 * 1000) return true
  return false
}

export function payLinks(handles: { venmo?: string | null; cashapp?: string | null; paypal?: string | null }, amountCents: number, note: string) {
  const dollars = (amountCents / 100).toFixed(2).replace(/\.00$/, "")
  const encoded = encodeURIComponent(note)
  const links: { method: "venmo" | "cashapp" | "paypal"; label: string; href: string }[] = []
  const venmo = handles.venmo?.replace(/^@/, "").trim()
  const cash = handles.cashapp?.replace(/^\$/, "").trim()
  const paypal = handles.paypal?.replace(/^@/, "").trim()
  if (venmo) links.push({ method: "venmo", label: "Venmo", href: `https://venmo.com/${encodeURIComponent(venmo)}?txn=pay&amount=${dollars}&note=${encoded}` })
  if (cash) links.push({ method: "cashapp", label: "Cash App", href: `https://cash.app/$${encodeURIComponent(cash)}/${dollars}` })
  if (paypal) links.push({ method: "paypal", label: "PayPal", href: `https://paypal.me/${encodeURIComponent(paypal)}/${dollars}` })
  return links
}

export const QUARTER_LABELS = ["Q1", "Q2", "Q3", "Final"] as const

export function quarterLabel(period: number): string {
  return QUARTER_LABELS[period - 1] ?? `Q${period}`
}

/** Clock label while the game is being played. The fourth payout is "Final" only after the whistle. */
export function livePeriodLabel(period: number): string {
  if (period >= 5) return "OT"
  if (period >= 1 && period <= 4) return `Q${period}`
  return "Pregame"
}
