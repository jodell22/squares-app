"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { buttonVariants } from "@/components/ui/button"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { HostMoney } from "@/components/host-money"
import { PlayList, QuarterRail, ScoreHeader, SquaresGrid, type BoardZoom } from "@/components/squares-grid"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, formatKickoff } from "@/lib/api-client"
import type { BoardView } from "@/lib/board-view"
import { formatMoney, playerKey } from "@/lib/money"
import { publicBoardUrl } from "@/lib/share"

export function HostConsole({ initial, canonicalBase }: { initial: BoardView; canonicalBase: string }) {
  const router = useRouter()
  const [board, setBoard] = useState(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [correcting, setCorrecting] = useState<number | null>(null)
  const [awayBucket, setAwayBucket] = useState(initial.buckets[0]?.id ?? "")
  const [homeBucket, setHomeBucket] = useState(initial.buckets[0]?.id ?? "")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState("")
  const [zoom, setZoom] = useState<BoardZoom>("fit")

  async function refresh() {
    const next = await api<BoardView>(`/api/grids/${board.id}/sync`, { method: "POST", body: {} })
    setBoard(next)
    return next
  }

  useEffect(() => {
    let stop = false
    const id = window.setInterval(async () => {
      if (document.hidden) return
      try {
        const next = await api<BoardView>(`/api/boards/${board.slug}/live`)
        if (!stop) setBoard(next)
      } catch {
        /* host still has the last good board */
      }
    }, board.game.state === "in" ? 10000 : board.status === "open" ? 15000 : 40000)
    return () => {
      stop = true
      window.clearInterval(id)
    }
  }, [board.slug, board.game.state, board.status])

  async function act(label: string, url: string, body?: unknown, method = "POST") {
    setBusy(label)
    try {
      await api(url, { method, body })
      await refresh()
      toast.success(label)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That didn't work")
    } finally {
      setBusy(null)
    }
  }

  const share = publicBoardUrl(board.slug, canonicalBase)
  const paidGroups = groupPaid(board)

  async function setGroupPaid(group: PaidGroup, paid: boolean) {
    const targets = board.squares.filter((square) => square.playerName && (square.playerId || playerKey(square.playerName)) === group.key)
    setBoard((current) => ({
      ...current,
      squares: current.squares.map((square) => (targets.some((item) => item.id === square.id) ? { ...square, paid } : square)),
      paidCount: current.squares.filter((square) => (targets.some((item) => item.id === square.id) ? paid : square.paid)).length,
    }))
    try {
      await Promise.all(targets.map((square) => api(`/api/grids/${board.id}/squares/${square.id}`, { method: "PATCH", body: { paid } })))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update payment")
      refresh().catch(() => undefined)
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-3 py-4 sm:px-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Host board</p>
          <h1 className="font-heading text-3xl tracking-tight">{board.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {board.away.abbr} at {board.home.abbr} · {formatKickoff(board.kickoffAt)} · {board.claimedCount}/100 claimed
            {board.free ? " · Free board" : ` · ${board.paidCount} paid`}
          </p>
        </div>
        <Link href="/host" className={buttonVariants({ variant: "outline", className: "h-11" })}>
          All boards
        </Link>
      </div>

      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl">Share link</h2>
            <p className="text-sm text-muted-foreground">Anyone with the link can watch. They claim a square from the board.</p>
          </div>
          <Button
            className="h-11"
            onClick={async () => {
              const url = share.startsWith("http") ? share : `${window.location.origin}${share}`
              await navigator.clipboard.writeText(url)
              toast.success("Link copied")
            }}
          >
            Copy link
          </Button>
        </div>
        <p className="mt-2 break-all rounded-lg bg-muted px-3 py-3 font-mono text-sm">{share.startsWith("http") ? share : "Opens on this site"}</p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-heading text-xl">Fill</h2>
          <p className="font-score text-sm">{board.claimedCount}/100</p>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted" role="meter" aria-valuenow={board.claimedCount} aria-valuemin={0} aria-valuemax={100} aria-label="Squares claimed">
          <div className="h-full bg-primary" style={{ width: `${board.claimedCount}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {board.free ? "Free board." : `${board.paidCount} marked paid · ${formatMoney(board.priceCents)} a square.`}
          {board.game.detail ? ` ${board.game.detail}.` : ""}
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button className="h-11" disabled={busy != null || board.status !== "open"} onClick={() => act("Claims closed", `/api/grids/${board.id}/lock`)}>
          Close claims
        </Button>
        <Button className="h-11" disabled={busy != null || board.status !== "locked"} onClick={() => act("Numbers shuffled", `/api/grids/${board.id}/draw`)}>
          Shuffle the numbers
        </Button>
        {board.status === "locked" && (
          <Button variant="outline" className="h-11" disabled={busy != null} onClick={() => act("Claims reopened", `/api/grids/${board.id}/unlock`)}>
            Reopen claims
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {board.status === "open"
          ? "Close claims when the board is full, then shuffle the numbers."
          : board.status === "locked"
            ? "Claims are closed. Shuffle the numbers to assign the ten kinds of score."
            : "Claims are closed and the numbers are set."}
      </p>

      {!board.free && (
        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-xl">Paid</h2>
            <Button variant="outline" className="h-11" disabled={busy != null} onClick={() => act("Claimed squares marked paid", `/api/grids/${board.id}/paid`, {})}>
              Mark claimed paid
            </Button>
          </div>
          {paidGroups.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No claims yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {paidGroups.map((group) => {
                const allPaid = group.paid === group.squares
                return (
                  <li key={group.key} className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
                    <div>
                      <div className="font-medium">{group.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {group.paid} of {group.squares} paid · {formatMoney(group.squares * board.priceCents)}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={allPaid}
                      aria-label={`${allPaid ? "Paid" : "Unpaid"} for ${group.name}`}
                      className={`relative h-11 w-16 shrink-0 rounded-full ${allPaid ? "bg-primary" : "bg-muted"}`}
                      onClick={() => setGroupPaid(group, !allPaid)}
                    >
                      <span className={`absolute top-1 size-9 rounded-full bg-white shadow ${allPaid ? "right-1" : "left-1"}`} />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {board.syncError && <p className="rounded-2xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm">{board.syncError}</p>}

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
        </div>
        <div className="mt-3 px-2 pb-4 sm:px-4">
          <SquaresGrid
            board={board}
            mode="host"
            zoom={zoom}
            onCell={(row, col) => {
              const square = board.squares.find((item) => item.row === row && item.col === col)
              if (!square) return
              setEditingId(square.id)
              setEditName(square.playerName ?? "")
            }}
            onTogglePaid={(squareId, paid) => {
              setBoard((current) => ({
                ...current,
                squares: current.squares.map((square) => (square.id === squareId ? { ...square, paid } : square)),
                paidCount: current.squares.filter((square) => (square.id === squareId ? paid : square.paid)).length,
              }))
              api(`/api/grids/${board.id}/squares/${squareId}`, { method: "PATCH", body: { paid } }).catch((error) => {
                toast.error(error instanceof Error ? error.message : "Could not update payment")
                refresh().catch(() => undefined)
              })
            }}
          />
        </div>
        <p className="px-3 pb-4 text-[11px] text-muted-foreground sm:px-5">
          Tap a square to rename, reassign, or remove it.
          {board.free ? " This is a free board." : ` Price ${formatMoney(board.priceCents)}. Pot from paid squares ${formatMoney(board.priceCents * board.paidCount)}.`}
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-11" disabled={busy != null} onClick={() => act("Score refreshed", `/api/grids/${board.id}/sync`, {})}>
          Refresh score
        </Button>
        <Button variant="ghost" className="h-11 text-destructive" onClick={() => setConfirmDelete(true)}>
          Delete
        </Button>
      </div>

      {board.status === "drawn" && (
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="font-heading text-xl">Correct a quarter</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Use this if a play was classified wrong. Reset puts the automatic result back.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {board.quarters.map((quarter) => (
              <Button key={quarter.period} variant="outline" className="h-9" onClick={() => setCorrecting(quarter.period)}>
                {quarter.label}
                {quarter.source === "manual" ? " · edited" : ""}
              </Button>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="font-heading text-xl">Scoring plays</h2>
        <div className="mt-3">
          <PlayList board={board} />
        </div>
      </section>

      <HostMoney board={board} onChange={setBoard} />

      <details className="rounded-2xl border border-border bg-card p-4">
        <summary className="cursor-pointer font-heading text-xl">Rules on the share page</summary>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{board.rules}</p>
      </details>

      <Dialog open={editingId != null} onOpenChange={(open) => !open && setEditingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit this square</DialogTitle>
            <DialogDescription>Rename it, give it to someone else, mark it paid, or clear it.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="edit-name">Name</Label>
            <Input id="edit-name" value={editName} onChange={(event) => setEditName(event.target.value)} className="h-10" />
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              variant="outline"
              className="h-10"
              onClick={() => {
                if (!editingId) return
                act("Square cleared", `/api/grids/${board.id}/squares/${editingId}`, { clear: true }, "PATCH").then(() => setEditingId(null))
              }}
            >
              Remove
            </Button>
            {!board.free && (
              <Button
                variant="outline"
                className="h-10"
                onClick={() => {
                  if (!editingId) return
                  const square = board.squares.find((item) => item.id === editingId)
                  act(square?.paid ? "Marked unpaid" : "Marked paid", `/api/grids/${board.id}/squares/${editingId}`, { paid: !square?.paid }, "PATCH")
                }}
              >
                Toggle paid
              </Button>
            )}
            <Button
              className="h-10"
              onClick={() => {
                if (!editingId) return
                act("Name updated", `/api/grids/${board.id}/squares/${editingId}`, { name: editName }, "PATCH").then(() => setEditingId(null))
              }}
            >
              Save name
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this board?</DialogTitle>
            <DialogDescription>Names, payments, and the draw go with it. This does not touch the real game.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="destructive"
              className="h-10"
              onClick={async () => {
                await api(`/api/grids/${board.id}`, { method: "DELETE" })
                router.push("/host")
              }}
            >
              Delete board
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={correcting != null} onOpenChange={(open) => !open && setCorrecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set {correcting ? board.quarters[correcting - 1]?.label : ""} by hand</DialogTitle>
            <DialogDescription>Away is the row. Home is the column.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm">
            {board.away.abbr}
            <select className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2" value={awayBucket} onChange={(event) => setAwayBucket(event.target.value)}>
              {board.buckets.map((bucket) => (
                <option key={bucket.id} value={bucket.id}>
                  {bucket.shortLabel}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            {board.home.abbr}
            <select className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2" value={homeBucket} onChange={(event) => setHomeBucket(event.target.value)}>
              {board.buckets.map((bucket) => (
                <option key={bucket.id} value={bucket.id}>
                  {bucket.shortLabel}
                </option>
              ))}
            </select>
          </label>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() =>
                correcting &&
                act("Automatic result restored", `/api/grids/${board.id}/quarters`, { period: correcting, reset: true }).then(() => setCorrecting(null))
              }
            >
              Reset
            </Button>
            <Button
              onClick={() =>
                correcting &&
                act("Quarter updated", `/api/grids/${board.id}/quarters`, {
                  period: correcting,
                  awayBucketId: awayBucket,
                  homeBucketId: homeBucket,
                }).then(() => setCorrecting(null))
              }
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

type PaidGroup = { key: string; name: string; squares: number; paid: number }

function groupPaid(board: { squares: { playerName: string | null; playerId: string | null; paid: boolean }[] }): PaidGroup[] {
  const groups = new Map<string, PaidGroup>()
  for (const square of board.squares) {
    if (!square.playerName) continue
    const key = square.playerId || playerKey(square.playerName)
    const group = groups.get(key) ?? { key, name: square.playerName.trim(), squares: 0, paid: 0 }
    group.squares += 1
    if (square.paid) group.paid += 1
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name))
}
