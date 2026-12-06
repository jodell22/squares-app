"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { api, formatKickoff } from "@/lib/api-client"
import { DEFAULT_RULES } from "@/lib/copy"
import { autoLabel, bucketsForPreset, type BucketPresetId } from "@/lib/scoring/buckets"
import type { Bucket } from "@/lib/scoring/types"
import { publicBoardUrl } from "@/lib/share"

type Game = {
  eventId: string
  shortName: string
  name: string
  start: string
  statusDetail: string
  state: string
  league?: "nfl" | "college-football"
  home: { abbreviation: string; displayName: string }
  away: { abbreviation: string; displayName: string }
}

type Slate = "nfl" | "college-football" | "this-week"

const fieldClass = "mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"

export function NewGridForm({ shareBase }: { shareBase: string }) {
  const now = new Date()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [created, setCreated] = useState<{ id: string; slug: string } | null>(null)
  const [name, setName] = useState("")
  const [rules, setRules] = useState(DEFAULT_RULES)
  const [slate, setSlate] = useState<Slate>("nfl")
  const [league, setLeague] = useState<"nfl" | "college-football">("nfl")
  const [year, setYear] = useState(now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear())
  const [week, setWeek] = useState(10)
  const [seasonType, setSeasonType] = useState(2)
  const [games, setGames] = useState<Game[]>([])
  const [gamesError, setGamesError] = useState<string | null>(null)
  const [loadingGames, setLoadingGames] = useState(true)
  const [eventId, setEventId] = useState("")
  const [price, setPrice] = useState("10")
  const [payouts, setPayouts] = useState([20, 20, 20, 40])
  const [password, setPassword] = useState("")
  const [preset, setPreset] = useState<BucketPresetId>("tuned")
  const [buckets, setBuckets] = useState<Bucket[]>(bucketsForPreset("tuned"))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let stop = false
    const path =
      slate === "this-week"
        ? "/api/schedule?current=1&league=all"
        : `/api/schedule?league=${slate}&year=${year}&week=${week}&seasonType=${seasonType}`
    api<{ games: Game[] }>(path)
      .then((data) => {
        if (stop) return
        setGames(data.games)
        setEventId((current) => (data.games.some((game) => game.eventId === current) ? current : ""))
      })
      .catch((err: Error) => {
        if (!stop) setGamesError(err.message)
      })
      .finally(() => {
        if (!stop) setLoadingGames(false)
      })
    return () => {
      stop = true
    }
  }, [slate, year, week, seasonType])

  const payoutSum = payouts.reduce((sum, value) => sum + value, 0)
  const selected = games.find((game) => game.eventId === eventId && (slate === "this-week" ? game.league === league : true)) || games.find((game) => game.eventId === eventId)
  const years = useMemo(() => {
    const current = new Date().getFullYear()
    return [current - 2, current - 1, current, current + 1]
  }, [])
  const share = created ? publicBoardUrl(created.slug, shareBase) : ""

  function chooseSlate(next: Slate) {
    setLoadingGames(true)
    setGamesError(null)
    setSlate(next)
    if (next !== "this-week") setLeague(next)
  }

  function chooseGame(game: Game) {
    setEventId(game.eventId)
    if (game.league) setLeague(game.league)
  }

  function applyPreset(next: BucketPresetId) {
    setPreset(next)
    setBuckets(bucketsForPreset(next))
  }

  function editRange(id: string, field: "minYards" | "maxYards", raw: string) {
    setBuckets((current) =>
      current.map((bucket) => {
        if (bucket.id !== id) return bucket
        const value = raw === "" ? null : Number(raw)
        const next = { ...bucket, [field]: value }
        if (next.family !== "none" && next.family !== "special") {
          return { ...next, ...autoLabel(next) }
        }
        return next
      }),
    )
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await api<{ id: string; slug: string }>("/api/grids", {
        body: {
          name: name || (selected ? `${selected.away.abbreviation} at ${selected.home.abbreviation}` : ""),
          rules,
          league,
          eventId,
          priceDollars: Number(price),
          payouts,
          password,
          buckets,
          bucketPreset: preset,
        },
      })
      setCreated(result)
      setStep(3)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the board")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-accent">Step {step} of 3</p>
        <h1 className="font-heading text-4xl tracking-tight">{step === 3 ? "Share the link" : step === 2 ? "Rules and price" : "Pick the game"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">One game, one hundred squares, four payouts.</p>
      </div>

      <ol className="grid grid-cols-3 gap-2 text-sm">
        {["Game", "Rules", "Share"].map((label, index) => (
          <li key={label} className={`rounded-xl border px-3 py-2 ${step === index + 1 ? "border-primary bg-secondary" : "border-border"}`}>
            <span className="font-score text-xs text-muted-foreground">0{index + 1}</span>
            <div className="font-medium">{label}</div>
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["nfl", "NFL"],
                ["college-football", "College"],
                ["this-week", "This week"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={slate === id}
                className={`min-h-11 rounded-xl border px-2 text-sm font-semibold ${slate === id ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                onClick={() => chooseSlate(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {slate !== "this-week" ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm">
                Season
                <select className={fieldClass} value={year} onChange={(event) => { setLoadingGames(true); setGamesError(null); setYear(Number(event.target.value)) }}>
                  {years.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Type
                <select
                  className={fieldClass}
                  value={seasonType}
                  onChange={(event) => {
                    const next = Number(event.target.value)
                    setLoadingGames(true)
                    setGamesError(null)
                    setSeasonType(next)
                    if (next === 3 && week > 5) setWeek(5)
                  }}
                >
                  <option value={2}>Regular season</option>
                  <option value={3}>Playoffs</option>
                </select>
              </label>
              <label className="text-sm">
                Week
                <select className={fieldClass} value={week} onChange={(event) => { setLoadingGames(true); setGamesError(null); setWeek(Number(event.target.value)) }}>
                  {Array.from({ length: seasonType === 3 ? 5 : slate === "nfl" ? 18 : 16 }, (_, index) => index + 1).map((item) => (
                    <option key={item} value={item}>Week {item}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">NFL and college games on the current ESPN slate.</p>
          )}
          {loadingGames && <p className="text-sm text-muted-foreground">Loading the slate…</p>}
          {gamesError && <p className="text-sm text-destructive">{gamesError}</p>}
          {!loadingGames && !gamesError && games.length === 0 && <p className="text-sm text-muted-foreground">No games on this slate.</p>}
          <div className="grid gap-2">
            {games.map((game) => {
              const active = eventId === game.eventId && (slate !== "this-week" || game.league === league)
              return (
                <button
                  type="button"
                  key={`${game.league ?? slate}-${game.eventId}`}
                  onClick={() => chooseGame(game)}
                  className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm ${active ? "border-primary bg-secondary" : "border-border"}`}
                >
                  <div className="font-medium">
                    {slate === "this-week" ? `${game.league === "college-football" ? "College" : "NFL"} · ` : ""}
                    {game.away.abbreviation} at {game.home.abbreviation}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatKickoff(game.start)} · {game.statusDetail || game.state}
                  </div>
                </button>
              )
            })}
          </div>
          <Button type="button" className="h-11" disabled={!eventId} onClick={() => setStep(2)}>
            Next
          </Button>
        </section>
      ) : null}

      {step === 2 ? (
        <>
          <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Name and rules</h2>
            <p className="text-sm text-muted-foreground">
              {selected ? `${selected.away.abbreviation} at ${selected.home.abbreviation}` : "Pick a game first."}
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="grid-name">Board name</Label>
              <Input id="grid-name" value={name} onChange={(event) => setName(event.target.value)} className="h-11" placeholder="Sunday squares" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rules">Rules players will see</Label>
              <Textarea id="rules" value={rules} onChange={(event) => setRules(event.target.value)} rows={8} />
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Price</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="price">Price per square</Label>
                <Input id="price" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} className="h-11" />
                <p className="text-xs text-muted-foreground">Use 0 for a free board. Money buttons stay hidden.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Board password, optional</Label>
                <Input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="h-11" placeholder="Only to claim" />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {["Q1", "Q2", "Q3", "Final"].map((label, index) => (
                <label key={label} className="text-sm">
                  {label}
                  <Input
                    inputMode="numeric"
                    className="mt-1 h-11"
                    value={payouts[index]}
                    onChange={(event) => {
                      const next = [...payouts]
                      next[index] = Number(event.target.value)
                      setPayouts(next)
                    }}
                  />
                </label>
              ))}
            </div>
            <p className={`text-sm ${payoutSum === 100 ? "text-muted-foreground" : "text-destructive"}`}>
              {payoutSum === 100 ? "The split adds up to 100." : `These add up to ${payoutSum}. They need to add up to 100.`}
            </p>
          </section>

          <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Kinds of score</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => applyPreset("tuned")} className={`min-h-11 rounded-xl border p-3 text-left ${preset === "tuned" ? "border-primary bg-secondary" : "border-border"}`}>
                <div className="font-medium">Tuned, 2024–25</div>
                <p className="text-xs text-muted-foreground">Four field-goal bands. Long passes share a square with defensive scores so the board stays even.</p>
              </button>
              <button type="button" onClick={() => applyPreset("classic")} className={`min-h-11 rounded-xl border p-3 text-left ${preset === "classic" ? "border-primary bg-secondary" : "border-border"}`}>
                <div className="font-medium">Classic scoring plays</div>
                <p className="text-xs text-muted-foreground">The superbowlsquares.org cuts. Defensive scores stay rare, on their own row.</p>
              </button>
            </div>
            <ul className="space-y-2">
              {buckets.map((bucket) => (
                <li key={bucket.id} className="rounded-xl bg-muted/60 px-3 py-2 text-sm">
                  <div className="font-medium">{bucket.shortLabel}</div>
                  <p className="text-xs text-muted-foreground">{bucket.description}</p>
                  {bucket.family !== "none" && bucket.family !== "special" && (
                    <div className="mt-2 flex gap-2">
                      <label className="text-xs">
                        Min yards
                        <Input className="mt-1 h-11" inputMode="numeric" value={bucket.minYards ?? ""} onChange={(event) => editRange(bucket.id, "minYards", event.target.value)} />
                      </label>
                      <label className="text-xs">
                        Max yards
                        <Input className="mt-1 h-11" inputMode="numeric" placeholder="no max" value={bucket.maxYards ?? ""} onChange={(event) => editRange(bucket.id, "maxYards", event.target.value)} />
                      </label>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">Yards that match no row land on the special bucket. A kicked extra point never counts. A successful two-point play does.</p>
          </section>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="h-11" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button type="submit" className="h-11" disabled={busy || !eventId || payoutSum !== 100}>
              {busy ? "Creating…" : "Create board"}
            </Button>
          </div>
        </>
      ) : null}

      {step === 3 && created ? (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="font-heading text-xl">Share link</h2>
          <p className="text-sm text-muted-foreground">Anyone with this link can watch. They claim a square from the board.</p>
          <p className="break-all rounded-lg bg-muted px-3 py-3 font-mono text-sm">{share.startsWith("http") ? share : "Opens on this site"}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              className="h-11"
              onClick={async () => {
                const url = share.startsWith("http") ? share : `${window.location.origin}${share}`
                await navigator.clipboard.writeText(url)
                toast.success("Link copied")
              }}
            >
              Copy link
            </Button>
            <Link href={`/host/grids/${created.id}`} className={buttonVariants({ variant: "outline", className: "h-11" })}>
              Open the host board
            </Link>
            <Link href={`/g/${created.slug}`} className={buttonVariants({ variant: "outline", className: "h-11" })}>
              Open the share link
            </Link>
          </div>
        </section>
      ) : null}
    </form>
  )
}
