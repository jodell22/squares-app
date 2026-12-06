import { redirect } from "next/navigation"
import { GoogleSignIn } from "@/components/google-sign-in"
import { LoginForm } from "@/components/login-form"
import { SiteHeader } from "@/components/site-header"
import { callbackUrlFrom, devGoogleFallbackEnabled, ensureBootstrapHost, getCurrentUser } from "@/lib/auth"
import { userCount } from "@/lib/grid-actions"

export const dynamic = "force-dynamic"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; next?: string; error?: string }>
}) {
  await ensureBootstrapHost()
  const user = await getCurrentUser()
  const params = await searchParams
  const nextPath = callbackUrlFrom(params)
  if (user) redirect(nextPath)
  const needsSetup = (await userCount()) === 0
  const devFallback = devGoogleFallbackEnabled()
  return (
    <div>
      <SiteHeader />
      <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-10">
        <div>
          <h1 className="font-heading text-4xl tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Sign in with Google to set up a board. Anyone with an account can own boards. Players claim squares from the share link and do not need to sign in.
          </p>
        </div>
        {params.error ? (
          <p className="rounded-2xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {params.error === "GoogleNotConfigured"
              ? "Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server."
              : "Google sign-in didn’t complete. Try again, or use email."}
          </p>
        ) : null}
        <GoogleSignIn nextPath={nextPath} devFallback={devFallback} />
        <LoginForm needsSetup={needsSetup} nextPath={nextPath} />
      </main>
    </div>
  )
}
