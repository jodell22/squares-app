"use client"

import { useEffect, useId, useRef } from "react"
import { CLAIM_SHEET_TITLE, RANDOM_SQUARE_LABEL, RETURNING_PLAYER_LABEL, claimAsLabel } from "@/lib/claim-sheet"
import { PLAYER_ICONS } from "@/lib/copy"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function ClaimSheet({
  open,
  mode,
  name,
  pin,
  password,
  playerId,
  roster,
  hasPassword,
  icon,
  busy,
  error,
  onName,
  onPin,
  onPassword,
  onPlayer,
  onIcon,
  onMode,
  onClaim,
  onClose,
}: {
  open: boolean
  mode: "new" | "returning" | "ready"
  name: string
  pin: string
  password: string
  playerId: string
  roster: { id: string; name: string }[]
  hasPassword: boolean
  icon: string
  busy: boolean
  error: string | null
  onName: (value: string) => void
  onPin: (value: string) => void
  onPassword: (value: string) => void
  onPlayer: (value: string) => void
  onIcon: (value: string) => void
  onMode: (mode: "new" | "returning" | "ready") => void
  onClaim: (random: boolean) => void
  onClose: () => void
}) {
  const titleId = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const selected = roster.find((player) => player.id === playerId)
  const claimName = mode === "returning" ? (selected?.name ?? "") : name
  const pinReady = mode === "ready" || /^\d{4}$/.test(pin)
  const nameReady = mode === "ready" || (mode === "returning" ? Boolean(playerId) : claimName.trim().length > 0)
  const disabled = busy || !pinReady || !nameReady

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => nameRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [open, mode])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70" role="presentation">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-card p-5 text-card-foreground shadow-2xl"
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-muted" />
        <h2 id={titleId} className="font-heading text-2xl">
          {CLAIM_SHEET_TITLE}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Your name goes on the square. The PIN gets you back in on this phone.</p>

        {mode === "ready" ? (
          <p className="mt-4 text-sm font-medium">Playing as {name}</p>
        ) : null}

        {mode === "new" ? (
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="claim-name">Name</Label>
              <Input
                ref={nameRef}
                id="claim-name"
                value={name}
                onChange={(event) => onName(event.target.value)}
                className="h-11"
                placeholder="Mike"
                autoComplete="nickname"
              />
            </div>
            <PinField id="claim-pin" value={pin} onChange={onPin} />
          </div>
        ) : null}

        {mode === "returning" ? (
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="claim-existing">Name</Label>
              <select
                id="claim-existing"
                value={playerId}
                onChange={(event) => onPlayer(event.target.value)}
                className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm"
              >
                {roster.length === 0 ? <option value="">No names on this board yet</option> : null}
                {roster.map((player) => (
                  <option key={player.id} value={player.id}>
                    {player.name}
                  </option>
                ))}
              </select>
            </div>
            <PinField id="claim-existing-pin" value={pin} onChange={onPin} />
          </div>
        ) : null}

        {hasPassword ? (
          <div className="mt-3 space-y-1.5">
            <Label htmlFor="claim-password">Board password</Label>
            <Input id="claim-password" type="password" value={password} onChange={(event) => onPassword(event.target.value)} className="h-11" />
          </div>
        ) : null}

        <div className="mt-3">
          <Label>Icon, if you want one</Label>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={`size-11 rounded-lg border ${icon === "" ? "border-primary bg-secondary" : "border-border"}`} onClick={() => onIcon("")}>
              —
            </button>
            {PLAYER_ICONS.map((item) => (
              <button
                type="button"
                key={item}
                className={`size-11 rounded-lg border text-lg ${icon === item ? "border-primary bg-secondary" : "border-border"}`}
                onClick={() => onIcon(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <p role="alert" className="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
            {error}
          </p>
        ) : null}

        <Button type="button" className="mt-4 h-11 w-full" disabled={disabled} onClick={() => onClaim(false)}>
          {busy ? "Saving…" : claimAsLabel(claimName)}
        </Button>
        <Button type="button" variant="outline" className="mt-2 h-11 w-full" disabled={disabled} onClick={() => onClaim(true)}>
          {RANDOM_SQUARE_LABEL}
        </Button>

        {mode !== "returning" && roster.length > 0 ? (
          <button type="button" className="mt-3 min-h-11 w-full text-sm font-semibold text-ink-accent" onClick={() => onMode("returning")}>
            {RETURNING_PLAYER_LABEL}
          </button>
        ) : null}
        {mode === "returning" ? (
          <button type="button" className="mt-3 min-h-11 w-full text-sm font-semibold text-ink-accent" onClick={() => onMode("new")}>
            Use a new name
          </button>
        ) : null}
      </div>
    </div>
  )
}

function PinField({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>4-digit PIN</Label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 4))}
        className="font-score h-11 tracking-[0.3em]"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        placeholder="••••"
      />
    </div>
  )
}
