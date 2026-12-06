"use server"

import { redirect } from "next/navigation"
import { callbackUrlFrom, devGoogleFallbackEnabled, ensureBootstrapHost, googleCredentials, hostEmails, setSessionCookie, upsertGoogleUser } from "@/lib/auth"

export async function signInWithGoogle(formData: FormData) {
  const nextPath = callbackUrlFrom({
    callbackUrl: String(formData.get("callbackUrl") ?? ""),
    next: String(formData.get("next") ?? ""),
  })
  const continueTo = `/auth/continue?callbackUrl=${encodeURIComponent(nextPath)}`
  if (googleCredentials().configured) {
    const { signIn } = await import("@/auth")
    await signIn("google", { redirectTo: continueTo })
  }
  if (!devGoogleFallbackEnabled()) {
    redirect(`/login?callbackUrl=${encodeURIComponent(nextPath)}&error=GoogleNotConfigured`)
  }
  await ensureBootstrapHost()
  const email = hostEmails()[0] || "mitch@example.com"
  const name = process.env.HOST_NAME?.trim() || "Mitch"
  const user = await upsertGoogleUser({ sub: `dev:${email}`, email, name, image: null })
  await setSessionCookie(user.id, "host")
  redirect(nextPath)
}
