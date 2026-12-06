"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { ClaimSheet } from "@/components/claim-sheet"
import { LastPlayPanel } from "@/components/last-play"
import { Button } from "@/components/ui/button"
import { PlayList, QuarterRail, ScoreHeader, SquaresGrid, headerLabels, type BoardZoom } from "@/components/squares-grid"
import { api, formatKickoff } from "@/lib/api-client"
import type { BoardView } from "@/lib/board-view"
import { formatMoney, payLinks, payoutCents, settleBoard } from "@/lib/money"

type Tab = "board" | "mine" | "winners"
type SheetMode = "new" | "returning" | "ready"

export function PlayerBoard({ initial, accountName = null }: { initial: BoardView; accountName?: string | null }) {
  const [board, setBoard] = useState(initial)
  const [tab, setTab] = useState<Tab>("board")
  const [me, setMe] = useState<{ id: string; name: string } | null>(null)
  const [sheetMode, setSheetMode] = useState<SheetMode>("new")
  const [name, setName] = useState(accountName ?? "")
  const [pin, setPin] = useState("")
  const [playerId, setPlayerId] = useState(initial.roster[0]?.id ?? "")
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [icon, setIcon] = useState<string>("")
  const [password, setPassword] = useState("")
  const [token, setToken] = useState("")
  const [target, setTarget] = useState<{ row: number; col: number; release: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [zoom, setZoom] = useState<BoardZoom>("fit")
  const [highlightMine, setHighlightMine] = useState(true)

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const storedIcon = localStorage.getItem("sp-icon") || ""
      const storedToken = localStorage.getItem(`sp-session-${initial.slug}`) || ""
      setIcon(storedIcon)
      if (!storedToken) return
      setToken(storedToken)
      api<{ id: string; name: string }>(`/api/boards/${initial.slug}/session`, { method: "POST", body: { token: storedToken } })
        .then((player) => {
          setMe(player)
          setName(player.name)
          setSheetMode("ready")
        })
        .catch(() => {
          localStorage.removeItem(`sp-session-${initial.slug}`)
          setToken("")
        })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [initial.slug])

  useEffect(() => {
    let stop = false
    const tick = async () => {
      if (document.hidden) return
      try {
        const next = await api<BoardView>(`/api/boards/${initial.slug}/live`)
        if (!stop) {
          setBoard(next)
          setError(null)
        }
      } catch (err) {
        if (!stop) setError(err instanceof Error ? err.message : "Score feed hiccup")
      }
    }
    const interval = board.game.state === "in" ? 10000 : board.status === "open" ? 15000 : 45000
    const id = window.setInterval(tick, interval)
    return () => {
      stop = true
      window.clearInterval(id)
    }
  }, [initial.slug, board.game.state, board.status])

  const yours = useMemo(() => {
    const set = new Set<string>()
    if (!me) return set
    for (const square of board.squares) {
      if (square.playerId === me.id) {
        set.add(`${square.row}-${square.col}`)
        set.add(square.id)
      }
    }
    return set
  }, [board.squares, me])

  const mineSquares = useMemo(
    () => (me ? board.squares.filter((square) => square.playerId === me.id) : []),
    [board.squares, me],
  )
  const fullPot = useMemo(() => payoutCents(board.priceCents, 100, board.payouts), [board])
  const owed = mineSquares.length * board.priceCents
  const links = payLinks(board.handles, owed, `Squares – ${board.name} – ${mineSquares.length} square${mineSquares.length === 1 ? "" : "s"}`)
  const venmo = links.find((link) => link.method === "venmo")
  const otherLinks = links.filter((link) => link.method !== "venmo")
  const settlement = settleBoard({
    priceCents: board.priceCents,
    payouts: board.payouts,
    onlyPaidSquaresWin: board.onlyPaidSquaresWin,
    squares: board.squares.map((square) => ({ name: square.playerName, playerId: square.playerId, paid: square.paid, row: square.row, col: square.col })),
    quarters: board.quarters.map((quarter) => ({ period: quarter.period, official: quarter.official, row: quarter.row, col: quarter.col })),
  })
  const labels = headerLabels(board)
  const winningNow = board.inPlay ? mineSquares.filter((square) => square.row === board.inPlay?.row && square.col === board.inPlay?.col).length : 0

  function remember(result: { token: string; player: { id: string; name: string } }) {
    localStorage.setItem(`sp-session-${board.slug}`, result.token)
    setToken(result.token)
    setMe(result.player)
    setName(result.player.name)
    setSheetMode("ready")
    setSheetError(null)
  }

  async function release() {
    if (!target) return
    setBusy(true)
    try {
      await api(`/api/boards/${board.slug}/release`, { method: "POST", body: { row: target.row, col: target.col, token } })
      setBoard(await api<BoardView>(`/api/boards/${board.slug}/live`))
      setTarget(null)
      toast.success("Square released.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not release that square")
    } finally {
      setBusy(false)
    }
  }

  async function reportPaid(method = "cash") {
    setBusy(true)
    try {
      await api(`/api/boards/${board.slug}/payment`, { method: "POST", body: { token, method, handle: method === "cash" ? "cash" : "" } })
      setBoard(await api<BoardView>(`/api/boards/${board.slug}/live`))
      toast.success(method === "cash" ? "The host can confirm your cash." : "The host can see that you paid.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record that")
    } finally {
      setBusy(false)
    }
  }

  async function claim(random: boolean) {
    if (!target && !random) return
    setBusy(true)
    setSheetError(null)
    try {
      const result = await api<{ token: string; player: { id: string; name: string }; row: number; col: number }>(
        `/api/boards/${board.slug}/quick-claim`,
        {
          body: {
            random,
            row: target?.row,
            col: target?.col,
            token: sheetMode === "ready" ? token : undefined,
            name: sheetMode === "new" ? name : undefined,
            pin: sheetMode === "ready" ? undefined : pin,
            playerId: sheetMode === "returning" ? playerId : undefined,
            password: password || undefined,
            icon: icon || null,
          },
        },
      )
      localStorage.setItem("sp-icon", icon)
      remember(result)
      setBoard(await api<BoardView>(`/api/boards/${board.slug}/live`))
      setTarget(null)
      toast.success(`${result.player.name} is on the board.`)
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not claim that square")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-3 py-4 pb-28 sm:px-4 md:pb-8">
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{board.gameName}</p>
        <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">{board.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatKickoff(board.kickoffAt)} · {board.free ? "Free board" : `${formatMoney(board.priceCents)} a square`} · {board.claimedCount}/100 claimed
          {board.hasPassword ? " · password to claim" : ""}
          {me ? ` · playing as ${me.name}` : ""}
        </p>
        {me ? (
          <button
            type="button"
            className="mt-2 min-h-11 text-sm font-semibold text-ink-accent"
            onClick={() => {
              localStorage.removeItem(`sp-session-${board.slug}`)
              setToken("")
              setMe(null)
              setSheetMode("new")
            }}
          >
            Switch player
          </button>
        ) : null}
      </div>

      <nav
        aria-label="Board sections"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur md:static md:rounded-2xl md:border"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto grid max-w-6xl grid-cols-3">
          {(
            [
              ["board", "Board"],
              ["mine", "Mine"],
              ["winners", "Winners"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`min-h-11 text-sm font-semibold ${tab === id ? "text-ink-accent" : "text-muted-foreground"}`}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      {error || board.syncError ? (
        <p className="rounded-2xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm">
          {board.syncError || error} The last saved score is still on the board.
        </p>
      ) : null}

      {tab === "board" ? (
        <>
          <section className="scoreboard">
            <ScoreHeader board={board} />
            <div className="px-3 pt-3 sm:px-5">
              <QuarterRail board={board} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2 px-3 sm:px-5">
              {(
                [
                  ["fit", "Fit"],
                  ["75", "75%"],
                  ["100", "100%"],
                  ["125", "125%"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={zoom === id}
                  className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${zoom === id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
                  onClick={() => setZoom(id)}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={highlightMine}
                className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${highlightMine ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
                onClick={() => setHighlightMine((current) => !current)}
              >
                My squares
              </button>
            </div>
            <div className="mt-3 px-2 pb-4 sm:px-4">
              <SquaresGrid
                board={board}
                yours={yours}
                mode="play"
                zoom={zoom}
                highlightMine={highlightMine}
                onCell={(row, col) => {
                  if (board.status !== "open") {
                    toast("The host has locked this board.")
                    return
                  }
                  const square = board.squares.find((item) => item.row === row && item.col === col)
                  const mine = Boolean(me && square?.playerId === me.id)
                  setSheetError(null)
                  setTarget({ row, col, release: mine })
                  if (!mine) setSheetMode(me ? "ready" : "new")
                }}
              />
            </div>
            <p className="flex flex-wrap gap-3 px-3 pb-4 text-[11px] text-muted-foreground sm:px-5">
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded-md bg-primary px-1 py-0.5 text-[9px] font-bold text-primary-foreground">NOW</span>
                winning on the current score
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm outline outline-2 outline-primary" />
                yours
              </span>
              <span>Drag the board to pan. Home {board.home.abbr} is across the top. Away {board.away.abbr} is down the side.</span>
            </p>
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <LastPlayPanel board={board} />
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="font-heading text-xl">Scoring plays</h2>
              <div className="mt-3">
                <PlayList board={board} />
              </div>
            </section>
          </div>
        </>
      ) : null}

      {tab === "mine" ? (
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="font-heading text-2xl">Mine</h2>
          {!me || mineSquares.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Tap an open square on the board. Your squares will list here with their headers.</p>
          ) : (
            <>
              <p className="mt-2 text-sm">
                {winningNow === 0
                  ? "None of your squares are winning now."
                  : winningNow === 1
                    ? "1 of your squares is winning now."
                    : `${winningNow} of your squares are winning now.`}
              </p>
              <ul className="mt-3 space-y-2">
                {mineSquares.map((square) => {
                  const away = labels.rows[square.row]?.short ?? "—"
                  const home = labels.cols[square.col]?.short ?? "—"
                  const winning = board.inPlay?.row === square.row && board.inPlay?.col === square.col
                  return (
                    <li key={square.id} className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-3">
                      <div>
                        <div className="font-medium">
                          {away} × {home}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {board.away.abbr} {away} · {board.home.abbr} {home}
                          {square.paid ? " · paid" : ""}
                        </div>
                      </div>
                      {winning ? <span className="rounded-md bg-primary px-2 py-1 text-[11px] font-bold text-primary-foreground">NOW</span> : null}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          {!board.free && mineSquares.length > 0 ? (
            <div className="mt-4">
              <h3 className="font-heading text-xl">Pay {formatMoney(owed)}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Pay the host directly for {mineSquares.length} square{mineSquares.length === 1 ? "" : "s"}. This app never touches the money.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {venmo ? (
                  <a href={venmo.href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">
                    Pay {formatMoney(owed)} with Venmo
                  </a>
                ) : (
                  <p className="text-sm text-muted-foreground">The host has not added a Venmo handle.</p>
                )}
                <button type="button" className="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 text-sm font-semibold" disabled={busy} onClick={() => reportPaid("cash")}>
                  I paid cash
                </button>
                {otherLinks.map((link) => (
                  <a key={link.method} href={link.href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 text-sm font-semibold">
                    Pay {formatMoney(owed)} with {link.label}
                  </a>
                ))}
              </div>
            </div>
          ) : null}
          {me ? (
            <Button type="button" variant="outline" className="mt-4 h-11" onClick={() => setTab("board")}>
              Back to the board
            </Button>
          ) : null}
        </section>
      ) : null}

      {tab === "winners" ? (
        <section className="flex flex-col gap-4">
          <div className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-2xl">Winners</h2>
            <ul className="mt-3 space-y-3">
              {board.quarters.map((quarter, index) => {
                const purse = settlement.quarters[index]
                return (
                  <li key={quarter.period} className="rounded-xl border border-border px-3 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-accent">{quarter.label}</span>
                      {quarter.official ? (
                        <span className="font-score text-sm font-semibold">
                          {board.away.abbr} {quarter.awayScore} · {board.home.abbr} {quarter.homeScore}
                        </span>
                      ) : null}
                    </div>
                    {quarter.official ? (
                      <p className="mt-1 text-sm">
                        {quarter.playerName || "Unclaimed"} · {board.away.abbr} {quarter.awayLabel} × {board.home.abbr} {quarter.homeLabel}
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">Waiting on the quarter</p>
                    )}
                    {!board.free && purse ? (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formatMoney(purse.purseCents)}
                        {purse.rolledInCents ? " with rollover" : ""}
                      </p>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </div>
          <div className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">How this works</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Each team’s latest scoring play picks a column or a row. Home {board.home.abbr} runs across the top, away {board.away.abbr} runs down the side.
              Where those two meet is the winner for that quarter. A kicked extra point does not count. If nobody owns that square
              {board.onlyPaidSquaresWin ? ", or it has not been marked paid," : ""} the quarter’s money rolls into the next one.
              {settlement.refundMode ? " The final had no winner, so the leftover money is refunded." : ""}
            </p>
            {!board.free && (
              <p className="mt-3 text-sm text-muted-foreground">
                Split {board.payouts.join("/")} from squares marked paid ({formatMoney(board.priceCents * board.paidCount)} in so far).
                If all 100 sell, the final starts at {formatMoney(fullPot[3] ?? 0)} before any rollover.
              </p>
            )}
            <h3 className="mt-4 font-heading text-lg">House rules</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{board.rules}</p>
          </div>
        </section>
      ) : null}

      {target?.release ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70" role="presentation">
          <button type="button" className="absolute inset-0" aria-label="Close" onClick={() => setTarget(null)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="release-title"
            className="relative w-full max-w-lg rounded-t-3xl border border-border bg-card p-5"
            style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
          >
            <h2 id="release-title" className="font-heading text-2xl">
              Release this square?
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">You can give it back while the board is still open.</p>
            <Button type="button" className="mt-4 h-11 w-full" disabled={busy} onClick={release}>
              {busy ? "Releasing…" : "Release it"}
            </Button>
          </div>
        </div>
      ) : (
        <ClaimSheet
          open={target != null}
          mode={sheetMode}
          name={name}
          pin={pin}
          password={password}
          playerId={playerId}
          roster={board.roster}
          hasPassword={board.hasPassword}
          icon={icon}
          busy={busy}
          error={sheetError}
          onName={setName}
          onPin={setPin}
          onPassword={setPassword}
          onPlayer={setPlayerId}
          onIcon={setIcon}
          onMode={setSheetMode}
          onClaim={claim}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  )
}
