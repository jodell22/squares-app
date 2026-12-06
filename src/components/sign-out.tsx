"use client"

import { useRouter } from "next/navigation"
import { api } from "@/lib/api-client"

export function SignOut() {
  const router = useRouter()
  return (
    <button
      type="button"
      className="text-sm text-muted-foreground underline"
      onClick={async () => {
        await api("/api/auth/logout", { method: "POST", body: {} })
        router.push("/")
        router.refresh()
      }}
    >
      Sign out
    </button>
  )
}
