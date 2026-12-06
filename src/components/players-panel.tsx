"use client"

import type { BoardView } from "@/lib/board-view"
import { formatMoney, playerKey, settleBoard } from "@/lib/money"

export function PlayersPanel({ board }: { board: BoardView }) {
  const settlement = settleBoard({
    priceCents: board.priceCents,
    payouts: board.payouts,
    onlyPaidSquaresWin: board.onlyPaidSquaresWin,
    squares: board.squares.map((square) => ({ name: square.playerName, playerId: square.playerId, paid: square.paid, row: square.row, col: square.col })),
    quarters: board.quarters.map((quarter) => ({ period: quarter.period, official: quarter.official, row: quarter.row, col: quarter.col })),
  })
  const now = board.inPlay && board.inPlay.row >= 0 ? board.squares.find((square) => square.row === board.inPlay?.row && square.col === board.inPlay?.col) : undefined
  const nowKey = now?.playerId || (now?.playerName ? playerKey(now.playerName) : null)
  const groups = new Map<string, { name: string; squares: number; paid: number }>()
  for (const square of board.squares) {
    if (!square.playerName) continue
    const key = square.playerId || playerKey(square.playerName)
    const group = groups.get(key) ?? { name: square.playerName.trim(), squares: 0, paid: 0 }
    group.squares += 1
    if (square.paid) group.paid += 1
    groups.set(key, group)
  }
  const rows = [...groups.entries()].sort((a, b) => b[1].squares - a[1].squares || a[1].name.localeCompare(b[1].name))

  return (
    <section className="rounded-2xl border border-border bg-card p-4 text-card-foreground">
      <h2 className="font-heading text-xl">Players</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Nobody has claimed a square yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {rows.map(([key, row]) => {
            const earned = settlement.earnings.find((item) => item.key === key)?.cents ?? 0
            const owed = (row.squares - row.paid) * board.priceCents
            return (
              <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <div className="font-medium">
                    {row.name}
                    {key === nowKey ? <span className="ml-2 rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">NOW</span> : null}
                  </div>
                  <div className="text-xs text-muted-foreground">{row.squares} square{row.squares === 1 ? "" : "s"}</div>
                </div>
                {!board.free && (
                  <div className="text-right text-xs text-muted-foreground">
                    <div>{row.paid ? `${formatMoney(row.paid * board.priceCents)} paid` : "Nothing paid yet"}</div>
                    {owed > 0 ? <div>{formatMoney(owed)} still owed</div> : null}
                    <div className="text-ink-accent">{formatMoney(earned)} earned</div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
