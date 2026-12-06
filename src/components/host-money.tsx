"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/api-client"
import type { BoardView } from "@/lib/board-view"
import { formatMoney, playerKey, settleBoard } from "@/lib/money"

export function HostMoney({ board, onChange }: { board: BoardView; onChange: (board: BoardView) => void }) {
  const [venmo, setVenmo] = useState(board.handles.venmo ?? "")
  const [cashapp, setCashapp] = useState(board.handles.cashapp ?? "")
  const [paypal, setPaypal] = useState(board.handles.paypal ?? "")
  const [maxSquares, setMaxSquares] = useState(board.maxSquaresPerPlayer ? String(board.maxSquaresPerPlayer) : "")
  const [onlyPaid, setOnlyPaid] = useState(board.onlyPaidSquaresWin)
  const settlement = settleBoard({
    priceCents: board.priceCents,
    payouts: board.payouts,
    onlyPaidSquaresWin: board.onlyPaidSquaresWin,
    squares: board.squares.map((square) => ({ name: square.playerName, playerId: square.playerId, paid: square.paid, row: square.row, col: square.col })),
    quarters: board.quarters.map((quarter) => ({ period: quarter.period, official: quarter.official, row: quarter.row, col: quarter.col })),
  })

  async function saveSettings() {
    try {
      await api(`/api/grids/${board.id}/settings`, {
        method: "POST",
        body: {
          venmo,
          cashapp,
          paypal,
          maxSquares: maxSquares.trim() ? Number(maxSquares) : null,
          onlyPaidSquaresWin: onlyPaid,
        },
      })
      const next = await api<BoardView>(`/api/boards/${board.slug}/live`)
      onChange(next)
      toast.success("Board settings saved")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save settings")
    }
  }

  async function mark(body: { playerKey: string; confirmed?: boolean; kind?: "payout" | "refund"; value?: boolean }) {
    await api(`/api/grids/${board.id}/ledger`, { method: "POST", body })
    onChange(await api<BoardView>(`/api/boards/${board.slug}/live`))
  }

  const people = groupPlayers(board)

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="font-heading text-xl">Board settings</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Max squares per player" hint="Blank means unlimited">
            <Input value={maxSquares} onChange={(event) => setMaxSquares(event.target.value)} inputMode="numeric" className="h-10" placeholder="Unlimited" />
          </Field>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input type="checkbox" checked={onlyPaid} onChange={(event) => setOnlyPaid(event.target.checked)} />
            Only paid squares can win
          </label>
          {!board.free && (
            <>
              <Field label="Venmo handle">
                <Input value={venmo} onChange={(event) => setVenmo(event.target.value)} className="h-10" placeholder="mitch" />
              </Field>
              <Field label="Cash App handle">
                <Input value={cashapp} onChange={(event) => setCashapp(event.target.value)} className="h-10" placeholder="mitch" />
              </Field>
              <Field label="PayPal.me handle">
                <Input value={paypal} onChange={(event) => setPaypal(event.target.value)} className="h-10" placeholder="mitch" />
              </Field>
            </>
          )}
        </div>
        <Button type="button" className="mt-3 h-10" onClick={saveSettings}>
          Save settings
        </Button>
        <p className="mt-3 text-sm text-muted-foreground">
          The board locks and draws the headers on its own when it fills up, or 5 minutes before kickoff. You can still lock it early.
        </p>
      </section>

      <HostRoster boardId={board.id} />

      {board.free ? (
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="font-heading text-xl">Free board</h2>
          <p className="mt-2 text-sm text-muted-foreground">No one pays in, so there is nothing to collect or pay out. Quarter winners still show on the board.</p>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Payment ledger</h2>
            <p className="mt-1 text-sm text-muted-foreground">The app does not move money. Confirm Venmo, Cash App, PayPal, or cash once you have it, then mark their squares paid.</p>
            {people.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">No claims yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {people.map((person) => {
                  const report = board.payments.find((payment) => payment.playerKey === person.key)
                  return (
                    <li key={person.key} className="rounded-xl border border-white/8 px-3 py-2 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-medium">{person.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {person.squares} squares · {formatMoney(person.squares * board.priceCents)} owed
                            {report ? ` · ${report.method} ${report.payerHandle} · ${report.status}` : " · no “I paid” yet"}
                          </div>
                        </div>
                        {report && (
                          <label className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={report.status === "confirmed"}
                              onChange={(event) => mark({ playerKey: person.key, confirmed: event.target.checked }).catch((error) => toast.error(error.message))}
                            />
                            Confirm payment
                          </label>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {settlement.refundMode ? (
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="font-heading text-xl">Refunds</h2>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                <li>The final had no eligible winner, so the leftover {formatMoney(settlement.unawardedCents)} goes back to the people who paid.</li>
                <li>Each refund matches the squares they paid for. The last person on the list absorbs rounding.</li>
                <li>Send the money to the handle they paid from, then check it off.</li>
              </ol>
              <ul className="mt-3 space-y-2">
                {settlement.refunds.map((refund) => {
                  const flag = board.settlements.find((row) => row.playerKey === refund.key)
                  const report = board.payments.find((payment) => payment.playerKey === refund.key)
                  return (
                    <li key={refund.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 px-3 py-2 text-sm">
                      <div>
                        <div className="font-medium">{refund.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {refund.squares} squares · paid {formatMoney(refund.paidCents)} · refund {formatMoney(refund.refundCents)}
                          {report ? ` · send to ${report.payerHandle}` : ""}
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={Boolean(flag?.refundPaid)}
                          onChange={(event) => mark({ playerKey: refund.key, kind: "refund", value: event.target.checked }).catch((error) => toast.error(error.message))}
                        />
                        Mark refunded
                      </label>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : (
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="font-heading text-xl">Payouts owed</h2>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                <li>A quarter pays the name on the winning square once that quarter is official.</li>
                <li>If that square is empty{board.onlyPaidSquaresWin ? ", or unpaid," : ""} the whole purse rolls into the next quarter.</li>
                <li>Pay the total, then check it off. The handle is where they paid you from.</li>
              </ol>
              {settlement.earnings.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No quarter has a winner yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {settlement.earnings.map((earning) => {
                    const flag = board.settlements.find((row) => row.playerKey === earning.key)
                    const report = board.payments.find((payment) => payment.playerKey === earning.key)
                    return (
                      <li key={earning.key} className="rounded-xl border border-white/8 px-3 py-2 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-medium">{earning.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {earning.quarters.map((quarter) => `${quarter.label} ${formatMoney(quarter.cents)}`).join(" · ")}
                              {report ? ` · ${report.payerHandle}` : ""}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold">{formatMoney(earning.cents)}</div>
                            <label className="flex items-center justify-end gap-2 text-xs">
                              <input
                                type="checkbox"
                                checked={Boolean(flag?.payoutPaid)}
                                onChange={(event) => mark({ playerKey: earning.key, kind: "payout", value: event.target.checked }).catch((error) => toast.error(error.message))}
                              />
                              Mark paid out
                            </label>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  )
}

function HostRoster({ boardId }: { boardId: string }) {
  const [players, setPlayers] = useState<{ id: string; name: string; hasPin: boolean; squares: number }[]>([])
  const [drafts, setDrafts] = useState<Record<string, { name: string; pin: string; intoId: string }>>({})

  const load = useCallback(async () => {
    const rows = await api<{ id: string; name: string; hasPin: boolean; squares: number }[]>(`/api/grids/${boardId}/players`)
    setPlayers(rows)
    setDrafts(Object.fromEntries(rows.map((player) => [player.id, { name: player.name, pin: "", intoId: rows.find((other) => other.id !== player.id)?.id ?? "" }])))
  }, [boardId])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      load().catch((error) => toast.error(error instanceof Error ? error.message : "Could not load players"))
    })
    return () => window.cancelAnimationFrame(frame)
  }, [load])

  async function act(body: { action: string; playerId: string; name?: string; pin?: string; intoId?: string }) {
    await api(`/api/grids/${boardId}/players`, { method: "POST", body })
    await load()
    toast.success("Player updated")
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="font-heading text-xl">Players</h2>
      <p className="mt-1 text-sm text-muted-foreground">Rename someone, merge two names into one, or set a new PIN when they forget it.</p>
      {players.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nobody has joined yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {players.map((player) => {
            const draft = drafts[player.id] ?? { name: player.name, pin: "", intoId: "" }
            return (
              <li key={player.id} className="rounded-xl border border-white/8 px-3 py-3 text-sm">
                <div className="font-medium">{player.name}</div>
                <div className="text-xs text-muted-foreground">
                  {player.squares} squares · {player.hasPin ? "PIN set" : "No PIN yet"}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Input value={draft.name} onChange={(event) => setDrafts((current) => ({ ...current, [player.id]: { ...draft, name: event.target.value } }))} className="h-9 max-w-48" />
                  <Button type="button" variant="outline" className="h-9" onClick={() => act({ action: "rename", playerId: player.id, name: draft.name }).catch((error) => toast.error(error.message))}>
                    Rename
                  </Button>
                  <Input value={draft.pin} onChange={(event) => setDrafts((current) => ({ ...current, [player.id]: { ...draft, pin: event.target.value } }))} className="h-9 w-24" inputMode="numeric" maxLength={4} placeholder="PIN" />
                  <Button type="button" variant="outline" className="h-9" onClick={() => act({ action: "pin", playerId: player.id, pin: draft.pin }).catch((error) => toast.error(error.message))}>
                    Set PIN
                  </Button>
                  {players.length > 1 && (
                    <>
                      <select value={draft.intoId} onChange={(event) => setDrafts((current) => ({ ...current, [player.id]: { ...draft, intoId: event.target.value } }))} className="h-9 rounded-lg border border-white/10 bg-[#10161e] px-2">
                        {players.filter((other) => other.id !== player.id).map((other) => (
                          <option key={other.id} value={other.id}>Into {other.name}</option>
                        ))}
                      </select>
                      <Button type="button" variant="outline" className="h-9" onClick={() => act({ action: "merge", playerId: player.id, intoId: draft.intoId }).catch((error) => toast.error(error.message))}>
                        Merge
                      </Button>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function groupPlayers(board: BoardView) {
  const groups = new Map<string, { key: string; name: string; squares: number }>()
  for (const square of board.squares) {
    if (!square.playerName) continue
    const key = square.playerId || playerKey(square.playerName)
    const group = groups.get(key) ?? { key, name: square.playerName.trim(), squares: 0 }
    group.squares += 1
    groups.set(key, group)
  }
  return [...groups.values()]
}
