"use client"

import { useEffect, useRef, useState } from "react"
import { boardCellSize } from "@/lib/claim-sheet"
import { formatClock } from "@/lib/api-client"
import type { BoardView } from "@/lib/board-view"
import { formatMoney, livePeriodLabel, quarterLabel, settleBoard } from "@/lib/money"

export type BoardZoom = "fit" | "75" | "100" | "125"

export function ScoreHeader({ board }: { board: BoardView }) {
  const live = board.game.state === "in"
  const owner =
    board.inPlay && board.inPlay.row >= 0
      ? board.squares.find((square) => square.row === board.inPlay?.row && square.col === board.inPlay?.col)
      : undefined
  return (
    <div>
      <div className="team-band" aria-hidden="true" />
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3 px-3 pt-3 sm:px-5">
        <TeamScore abbr={board.away.abbr} name={board.away.name} score={board.away.score} side="Away" />
        <div className="pb-1 text-center">
          <div className={`text-[11px] font-semibold uppercase tracking-[0.18em] ${live ? "text-ink-accent" : "text-muted-foreground"}`}>
            {live ? "Live" : board.game.detail || "Scheduled"}
          </div>
          <div className="font-score mt-1 text-xl font-semibold leading-none">{livePeriodLabel(board.game.period)}</div>
          <div className="font-score mt-1 text-lg font-semibold leading-none">{board.game.clock || "–:–"}</div>
        </div>
        <TeamScore abbr={board.home.abbr} name={board.home.name} score={board.home.score} side="Home" align="right" />
      </div>
      <p className="px-3 pt-3 pb-1 text-sm leading-5 sm:px-5">
        {board.inPlay ? (
          <>
            Winning now: {board.away.abbr} {board.inPlay.awayLabel} meets {board.home.abbr} {board.inPlay.homeLabel}.{" "}
            <span className="font-semibold">{owner?.playerName ? owner.playerName : "Open square"}</span>
          </>
        ) : (
          "The winning square shows up once a team has a latest score."
        )}
      </p>
    </div>
  )
}

function TeamScore({
  abbr,
  name,
  score,
  side,
  align = "left",
}: {
  abbr: string
  name: string
  score: number
  side: string
  align?: "left" | "right"
}) {
  return (
    <div className={align === "right" ? "text-right" : "text-left"}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{side}</div>
      <div className="font-score text-4xl font-semibold leading-none tracking-tight sm:text-5xl">{score}</div>
      <div className="mt-1 text-sm font-semibold">{abbr}</div>
      <div className="max-w-36 truncate text-xs text-muted-foreground">{name}</div>
    </div>
  )
}

export function QuarterRail({ board }: { board: BoardView }) {
  const settlement = settleBoard({
    priceCents: board.priceCents,
    payouts: board.payouts,
    onlyPaidSquaresWin: board.onlyPaidSquaresWin,
    squares: board.squares.map((square) => ({ name: square.playerName, playerId: square.playerId, paid: square.paid, row: square.row, col: square.col })),
    quarters: board.quarters.map((quarter) => ({ period: quarter.period, official: quarter.official, row: quarter.row, col: quarter.col })),
  })
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {board.quarters.map((quarter, index) => {
        const purse = settlement.quarters[index]
        return (
          <div key={quarter.period} className="rounded-2xl border border-border bg-card px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-accent">{quarter.label}</span>
              {quarter.official ? (
                <span className="font-score text-xs font-semibold">
                  {quarter.awayScore}–{quarter.homeScore}
                </span>
              ) : null}
            </div>
            {quarter.official ? (
              <>
                <div className="mt-1 text-sm font-medium leading-snug">
                  {quarter.playerName ? (
                    <>
                      {quarter.playerIcon ? `${quarter.playerIcon} ` : ""}
                      {quarter.playerName}
                    </>
                  ) : (
                    "Unclaimed"
                  )}
                </div>
                <div className="text-[11px] leading-snug text-muted-foreground">
                  {board.away.abbr} {quarter.awayLabel} · {board.home.abbr} {quarter.homeLabel}
                </div>
                {!board.free && (
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {formatMoney(purse?.purseCents ?? 0)}
                    {purse && purse.rolledInCents > 0 ? " with rollover" : ""}
                  </div>
                )}
              </>
            ) : (
              <div className="mt-1 text-sm text-muted-foreground">Waiting on the quarter</div>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function headerLabels(board: BoardView) {
  return {
    rows: labelsFor(board.rowBucketIds, board.buckets),
    cols: labelsFor(board.colBucketIds, board.buckets),
  }
}

export function SquaresGrid({
  board,
  yours,
  mode,
  zoom = "fit",
  highlightMine = true,
  onCell,
  onTogglePaid,
}: {
  board: BoardView
  yours?: Set<string>
  mode: "play" | "host"
  zoom?: BoardZoom
  highlightMine?: boolean
  onCell?: (row: number, col: number) => void
  onTogglePaid?: (squareId: string, paid: boolean) => void
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [fitCell, setFitCell] = useState(32)
  const [labelW, setLabelW] = useState(64)
  const { rows: rowLabels, cols: colLabels } = headerLabels(board)
  const wins = new Map<string, string[]>()
  for (const quarter of board.quarters) {
    if (!quarter.official || quarter.row == null || quarter.col == null) continue
    const key = `${quarter.row}-${quarter.col}`
    wins.set(key, [...(wins.get(key) ?? []), quarter.label])
  }

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const measure = () => {
      const width = el.clientWidth
      const label = Math.max(52, Math.min(92, Math.round(width * 0.2)))
      const cell = Math.max(22, Math.floor((width - label - 10) / 10))
      setLabelW(label)
      setFitCell(cell)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const cell = boardCellSize(zoom, fitCell)
  const headerW = zoom === "fit" ? labelW : Math.max(68, cell)

  return (
    <div className="flex gap-1">
      <div
        className="flex w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold tracking-[0.18em] uppercase sm:w-10 sm:text-xs"
        style={{ background: board.away.color, color: board.away.text, writingMode: "vertical-rl", transform: "rotate(180deg)" }}
      >
        {board.away.name}
      </div>
      <div className="min-w-0 flex-1">
        <div
          className="mb-1 rounded-xl px-3 py-2 text-center text-sm font-bold tracking-[0.16em] uppercase sm:text-base"
          style={{ background: board.home.color, color: board.home.text }}
        >
          {board.home.name}
        </div>
        <div ref={scrollerRef} className="board-scroll rounded-xl">
          <table className="border-separate border-spacing-1">
            <caption className="sr-only">
              Scoring plays squares. Away team {board.away.name} is the rows. Home team {board.home.name} is the columns. Drag to pan when the board is zoomed.
            </caption>
            <thead>
              <tr>
                <th
                  className="rounded-xl bg-card px-1 py-1 text-left align-bottom text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                  style={{ width: headerW, minWidth: headerW }}
                >
                  Away
                  <div className="text-sm font-semibold tracking-tight text-foreground normal-case">{board.away.abbr}</div>
                </th>
                {colLabels.map((label, col) => (
                  <th
                    key={`c-${col}`}
                    className="rounded-xl border border-border px-1 py-1 text-center text-[10px] leading-tight font-semibold"
                    style={{
                      width: cell,
                      minWidth: cell,
                      background: `color-mix(in srgb, ${board.home.color} 32%, var(--card))`,
                      color: "var(--foreground)",
                    }}
                    title={label.full}
                  >
                    <div className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Home</div>
                    {label.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 10 }, (_, row) => (
                <tr key={row}>
                  <th
                    className="rounded-xl border border-border px-1 py-1 text-left text-[10px] leading-tight font-semibold"
                    style={{
                      width: headerW,
                      minWidth: headerW,
                      background: `color-mix(in srgb, ${board.away.color} 32%, var(--card))`,
                      color: "var(--foreground)",
                    }}
                    title={rowLabels[row]?.full}
                  >
                    {rowLabels[row]?.short}
                  </th>
                  {Array.from({ length: 10 }, (_, col) => {
                    const square = board.squares.find((item) => item.row === row && item.col === col)
                    const key = `${row}-${col}`
                    const trophies = wins.get(key) ?? []
                    const inPlay = board.inPlay?.row === row && board.inPlay?.col === col
                    const mine = yours?.has(key) || (square ? yours?.has(square.id) : false)
                    const claimed = Boolean(square?.playerName)
                    const openForClaim = mode === "play" && !claimed && board.status === "open"
                    const canRelease = mode === "play" && mine && board.status === "open"
                    const interactive = openForClaim || canRelease || mode === "host"
                    return (
                      <td key={key} className="p-0">
                        <div
                          role={interactive ? "button" : undefined}
                          tabIndex={interactive ? 0 : undefined}
                          onClick={() => {
                            if (interactive) onCell?.(row, col)
                          }}
                          onKeyDown={(event) => {
                            if (interactive && (event.key === "Enter" || event.key === " ")) {
                              event.preventDefault()
                              onCell?.(row, col)
                            }
                          }}
                          className={[
                            "flex flex-col items-center justify-center rounded-xl px-0.5 text-center text-[10px] leading-tight",
                            trophies.length ? "bg-[var(--trophy)] text-[var(--trophy-foreground)]" : claimed ? "bg-secondary text-foreground" : "bg-muted text-muted-foreground",
                            inPlay ? "live-square z-[1]" : "",
                            highlightMine && mine ? "mine-square" : "",
                            interactive ? "cursor-pointer" : "",
                          ].join(" ")}
                          style={{ width: cell, height: cell, minWidth: cell, minHeight: cell }}
                          aria-current={inPlay ? "true" : undefined}
                          aria-label={
                            claimed
                              ? `${square?.playerName}${inPlay ? ", winning now" : ""}${mine ? ", your square" : ""}`
                              : `Open square, row ${row + 1}, column ${col + 1}`
                          }
                        >
                          {inPlay && (
                            <span className="mb-0.5 rounded-md bg-primary px-1 text-[9px] font-bold tracking-wide text-primary-foreground">NOW</span>
                          )}
                          {trophies.length > 0 && (
                            <span className="mb-0.5 flex flex-wrap justify-center gap-0.5">
                              {trophies.map((trophy) => (
                                <span key={trophy} className="rounded-md bg-[#f0c14d] px-1 text-[9px] font-bold text-[#2a2108]">
                                  {trophy}
                                </span>
                              ))}
                            </span>
                          )}
                          {claimed ? (
                            <span className="line-clamp-2 font-medium">
                              {square?.playerIcon ? `${square.playerIcon} ` : ""}
                              {square?.playerName}
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium tracking-wide">{mode === "play" ? "Open" : ""}</span>
                          )}
                          {mode === "host" && !board.free && square?.playerName && (
                            <button
                              type="button"
                              aria-pressed={square.paid}
                              onClick={(event) => {
                                event.stopPropagation()
                                onTogglePaid?.(square.id, !square.paid)
                              }}
                              className={`mt-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${square.paid ? "bg-primary text-primary-foreground" : "bg-background/40 text-foreground"}`}
                            >
                              {square.paid ? "Paid" : "Unpaid"}
                            </button>
                          )}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function labelsFor(ids: string[] | null, buckets: BoardView["buckets"]) {
  if (!ids) return Array.from({ length: 10 }, () => ({ short: "—", full: "Drawn after the board locks" }))
  return ids.map((id) => {
    const bucket = buckets.find((item) => item.id === id)
    return { short: bucket?.shortLabel ?? id, full: bucket ? `${bucket.label}. ${bucket.description}` : id }
  })
}

export function PlayList({ board }: { board: BoardView }) {
  if (!board.plays.length) {
    return <p className="text-sm text-muted-foreground">No scoring plays yet. The board is watching the game.</p>
  }
  return (
    <ol className="space-y-2">
      {[...board.plays].reverse().map((play) => (
        <li key={play.id} className="flex gap-3 rounded-xl border border-border bg-card px-3 py-2 text-sm">
          <div className="font-score w-14 shrink-0 text-xs text-muted-foreground">
            <div>{play.period >= 5 ? "OT" : `Q${play.period}`}</div>
            <div>{formatClock(play.clockSeconds)}</div>
          </div>
          <div className="min-w-0">
            <div className="font-medium">{play.text}</div>
            <div className="text-xs text-muted-foreground">
              {play.side === "away" ? board.away.abbr : board.home.abbr} → {play.bucketLabel} · {play.awayScore}–{play.homeScore}
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

export { quarterLabel }
