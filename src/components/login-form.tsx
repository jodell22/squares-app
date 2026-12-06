"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/api-client"

export function LoginForm({ needsSetup, nextPath }: { needsSetup: boolean; nextPath: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<"login" | "setup">(needsSetup ? "setup" : "login")
  const [email, setEmail] = useState("")
  const [name, setName] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === "setup") {
        await api("/api/auth/register", { body: { email, name, password } })
      } else {
        await api("/api/auth/login", { body: { email, password } })
      }
      router.push(nextPath)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in")
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="rounded-2xl border border-border bg-card p-4">
      <summary className="cursor-pointer text-sm text-muted-foreground">Use email instead</summary>
      <form onSubmit={submit} className="mt-4 space-y-3">
        {mode === "setup" && (
          <div className="space-y-1.5">
            <Label htmlFor="name">Your name</Label>
            <Input id="name" value={name} onChange={(event) => setName(event.target.value)} className="h-10" required />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="h-10" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete={mode === "setup" ? "new-password" : "current-password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-10"
            required
            minLength={8}
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" variant="secondary" className="h-10 w-full" disabled={busy}>
          {busy ? "Checking…" : mode === "setup" ? "Create host account" : "Sign in with email"}
        </Button>
        {needsSetup && mode === "login" && (
          <button type="button" className="text-sm underline" onClick={() => setMode("setup")}>
            Create the first host account
          </button>
        )}
      </form>
    </details>
  )
}
