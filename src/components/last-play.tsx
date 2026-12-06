"use client"

import { useState } from "react"
import type { BoardView } from "@/lib/board-view"
import { formatClock } from "@/lib/api-client"

export function LastPlayPanel({ board }: { board: BoardView }) {
  const [mode, setMode] = useState<"scoring" | "live">("scoring")
  const scoring = [...board.plays].reverse()[0]
  const situation = board.situation
  const scoringSide = scoring?.side === "away" ? board.away : board.home
  const liveSide = situation?.side === "away" ? board.away : situation?.side === "home" ? board.home : null

  return (
    <section className="rounded-2xl border border-border bg-card p-4 text-card-foreground">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl">Last play</h2>
          <div className="flex rounded-full bg-muted p-1 text-xs">
          <button type="button" className={tab(mode === "scoring")} onClick={() => setMode("scoring")}>
            Last scoring play
          </button>
          <button type="button" className={tab(mode === "live")} onClick={() => setMode("live")}>
            Last play
          </button>
        </div>
      </div>
      {mode === "scoring" ? (
        scoring ? (
          <div className="mt-3">
            <p className="text-lg font-medium leading-snug">{scoring.text}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {scoringSide.abbr} · {scoring.period >= 5 ? "OT" : `Q${scoring.period}`} · {formatClock(scoring.clockSeconds)} · {scoring.awayScore}–{scoring.homeScore}
            </p>
            <p className="mt-2 inline-flex rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-ink-accent">
              Square bucket: {scoring.bucketLabel}
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No scoring play yet. Payouts follow the latest scoring play, not every snap.</p>
        )
      ) : situation ? (
        <div className="mt-3">
          <p className="text-lg font-medium leading-snug">{situation.text}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {liveSide?.abbr || situation.teamAbbr || "On the field"}
            {situation.period ? ` · ${situation.period >= 5 ? "OT" : `Q${situation.period}`}` : ""}
            {situation.clock ? ` · ${situation.clock}` : ""}
            {situation.down ? ` · ${ordinal(situation.down)} & ${situation.distance ?? "goal"}` : ""}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">The live play feed has not posted a snap yet.</p>
      )}
      <Field board={board} />
    </section>
  )
}

function Field({ board }: { board: BoardView }) {
  const situation = board.situation
  const width = 320
  const height = 64
  const zone = 28
  const field = width - zone * 2
  const ball = situation?.ballYard == null ? null : zone + (situation.ballYard / 100) * field
  return (
    <div className="mt-4">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-16 w-full max-w-xl" role="img" aria-label="Field position">
        <rect x="0" y="4" width={zone} height={56} rx="4" fill={board.away.color} />
        <rect x={width - zone} y="4" width={zone} height={56} rx="4" fill={board.home.color} />
        <rect x={zone} y="4" width={field} height={56} fill="#0c3b22" />
        {Array.from({ length: 9 }, (_, index) => {
          const x = zone + ((index + 1) / 10) * field
          return <line key={index} x1={x} y1="4" x2={x} y2="60" stroke="#d7efe0" strokeOpacity="0.45" />
        })}
        <text x={zone / 2} y="36" textAnchor="middle" fontSize="8" fill={board.away.text}>
          {board.away.abbr}
        </text>
        <text x={width - zone / 2} y="36" textAnchor="middle" fontSize="8" fill={board.home.text}>
          {board.home.abbr}
        </text>
        {ball != null && <circle cx={ball} cy="32" r="6" fill="#ff5e28" stroke="#1a0c08" strokeWidth="1.5" />}
      </svg>
      <p className="mt-1 text-xs text-muted-foreground">
        {situation?.possession
          ? `${situation.possession === "away" ? board.away.abbr : board.home.abbr} has the ball${situation.down ? `, ${ordinal(situation.down)} & ${situation.distance ?? "goal"}` : ""}.`
          : "Yard line shows up once the game posts a situation."}
      </p>
    </div>
  )
}

function ordinal(down: number) {
  return down === 1 ? "1st" : down === 2 ? "2nd" : down === 3 ? "3rd" : `${down}th`
}

function tab(active: boolean) {
  return `min-h-11 rounded-full px-3 py-2 font-semibold ${active ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`
}
