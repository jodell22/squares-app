import type { Metadata } from "next"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"

export const metadata: Metadata = {
  title: "Terms",
  description: "How a Scoring Plays board works.",
}

export default function TermsPage() {
  return (
    <div>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-accent">Sixth Gear Sports</p>
        <h1 className="font-heading mt-2 text-4xl tracking-tight">Terms</h1>
        <div className="mt-6 space-y-4 text-sm leading-6 text-muted-foreground">
          <p>Scoring Plays is a squares board for one football game, operated by Sixth Gear Sports.</p>
          <p>
            The host sets the price, the house rules, and who has paid. The app does not collect or send money. Players pay the host directly, using the handle the host posted or cash.
          </p>
          <p>
            A quarter is won by the square where each team’s latest kind of score meets, the way the board explains it. The host can close claims and shuffle those headers.
          </p>
          <p>Anyone with the link can watch. Claiming a square uses the name and PIN on that board. Hosts sign in with Google to create and run a board.</p>
          <p>
            Questions: <a className="text-ink-accent underline-offset-4 hover:underline" href="mailto:james@sixthgearsports.com">james@sixthgearsports.com</a>
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
