import type { Metadata } from "next"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Scoring Plays stores, and what it does not.",
}

export default function PrivacyPage() {
  return (
    <div>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-accent">Sixth Gear Sports</p>
        <h1 className="font-heading mt-2 text-4xl tracking-tight">Privacy</h1>
        <div className="mt-6 space-y-4 text-sm leading-6 text-muted-foreground">
          <p>Scoring Plays is operated by Sixth Gear Sports.</p>
          <p>
            Hosts sign in with Google. We use that sign-in for the host’s name, email, and profile picture, so they can get back to the boards they create.
          </p>
          <p>
            Players do not need a Google account. When someone claims a square we store their name, a hash of their 4-digit PIN (not the PIN itself), and which squares they claimed. If they say they paid, we also store the method and the handle they type. Anyone with the board link can see the names on the squares.
          </p>
          <p>Scores and play text come from ESPN’s public feed. The app does not take payment.</p>
          <p>We don’t sell this information, and we don’t share it with other companies. Google handles the host sign-in.</p>
          <p>
            Questions: <a className="text-ink-accent underline-offset-4 hover:underline" href="mailto:james@sixthgearsports.com">james@sixthgearsports.com</a>
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
