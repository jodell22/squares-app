import { signInWithGoogle } from "@/app/login/actions"
import { Button } from "@/components/ui/button"

export function GoogleSignIn({ nextPath, devFallback }: { nextPath: string; devFallback: boolean }) {
  return (
    <form action={signInWithGoogle} className="space-y-2">
      <input type="hidden" name="callbackUrl" value={nextPath} />
      <Button type="submit" variant="outline" className="h-12 w-full !border-white/15 !bg-white text-base !text-[#111] shadow-[0_10px_40px_rgba(61,255,154,0.12)] transition hover:!bg-[#f3fff8]">
        <GoogleMark />
        Sign in with Google
      </Button>
      {devFallback ? (
        <p className="text-xs leading-5 text-muted-foreground">
          Google isn’t configured here, so this button signs you in locally as the host. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to use real Google accounts.
        </p>
      ) : null}
    </form>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="size-4" aria-hidden="true">
      <path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.8H9v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z" />
      <path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.6-1.9.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.9 10.7A5.4 5.4 0 0 1 3.6 9c0-.6.1-1.2.3-1.7V5H.9A9 9 0 0 0 0 9c0 1.4.3 2.8.9 4l3-2.3z" />
      <path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3L15 2.3A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z" />
    </svg>
  )
}
