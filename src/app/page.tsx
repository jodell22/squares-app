import Link from "next/link"
import { AccountMenu } from "@/components/account-menu"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"
import { buttonVariants } from "@/components/ui/button"
import { getCurrentUser } from "@/lib/auth"
import { tunedBuckets } from "@/lib/scoring/buckets"

const steps = [
  { title: "Claim a square", body: "The host sends a link. You put your name on an open square. No account, and no digits yet." },
  { title: "Draw the kinds of score", body: "Once the board is full, the host locks it and shuffles ten kinds of score onto the rows and columns." },
  { title: "Watch the last score", body: "Each quarter, the winner is where the two teams’ latest kinds of score meet. A kicked extra point changes nothing." },
]

export default async function HomePage() {
  const buckets = tunedBuckets()
  const user = await getCurrentUser()
  const setupHref = user ? "/host/grids/new" : `/login?callbackUrl=${encodeURIComponent("/host/grids/new")}`
  return (
    <div>
      <SiteHeader>
        <AccountMenu nextPath="/host" />
      </SiteHeader>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:py-16">
        <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-ink-accent">For one game, not the whole season</p>
            <h1 className="mt-3 max-w-xl text-5xl leading-[1.02] font-semibold tracking-tight text-balance sm:text-6xl">
              The square where the last scores meet.
            </h1>
            <p className="mt-4 max-w-xl text-lg leading-8 text-muted-foreground">
              A 10×10 squares pool that uses kinds of score instead of the digits 0–9. Home runs across the top, away down the side. At the end of each quarter, each team’s most recent score picks the winner.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={setupHref} className={buttonVariants({ className: "h-11 px-5" })}>
                Set up a board
              </Link>
              <a href="#kinds" className={buttonVariants({ variant: "outline", className: "h-11 px-5" })}>
                See the ten kinds
              </a>
            </div>
          </div>
          <ExampleCard />
        </div>

        <ol className="mt-16 grid gap-4 sm:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-border bg-card p-5 shadow-[0_12px_40px_rgba(0,0,0,0.18)] transition hover:border-primary/40">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-accent">0{index + 1}</div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{step.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>

        <section id="kinds" className="mt-16">
          <h2 className="text-3xl font-semibold tracking-tight">Ten kinds of score, tuned on two NFL seasons</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            Field goals decide a quarter more often than a pick-six, so the default board gives field goals four bands and lets a 25-yard passing touchdown share a square with defensive scores. On 572 games from 2024 and 2025, every header landed between 8.9% and 11.5% of quarter-ends. The classic scoring-plays cuts are still available when you make a board.
          </p>
          <ul className="mt-6 grid gap-2 sm:grid-cols-2">
            {buckets.map((bucket) => (
              <li key={bucket.id} className="rounded-xl border border-border bg-card px-3 py-2">
                <div className="font-medium">{bucket.label}</div>
                <p className="text-sm text-muted-foreground">{bucket.description}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}

function ExampleCard() {
  return (
    <div className="scoreboard">
      <div className="team-band" />
      <div className="flex items-end justify-between p-5 pb-0">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Away</div>
          <div className="font-score text-5xl font-semibold leading-none tracking-tight">17</div>
          <div className="mt-1 text-sm font-semibold">KC</div>
        </div>
        <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-accent">Halftime</div>
        <div className="text-right">
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Home</div>
          <div className="font-score text-5xl font-semibold leading-none tracking-tight">24</div>
          <div className="mt-1 text-sm font-semibold">PHI</div>
        </div>
      </div>
      <p className="mt-4 px-5 text-sm leading-6 text-muted-foreground">
        Home’s latest score is a 42-yard field goal. Away’s is a 16-yard touchdown pass. The square where <span className="text-ink-accent">Pass 9–24</span> meets <span className="text-ink-accent">FG 38–47</span> wins the quarter.
      </p>
      <div className="mt-4 grid grid-cols-4 gap-1 p-5 pt-0 text-center text-[10px]">
        <div />
        {["None", "FG 38–47", "Rush 1–3", "Pass 9–24"].map((label) => (
          <div key={label} className="rounded-lg border border-border bg-muted px-1 py-2 leading-tight">{label}</div>
        ))}
        {["Pass 1–8", "FG <30", "Pass 9–24", "Rush 4+"].map((row, rowIndex) => (
          <div key={row} className="contents">
            <div className="rounded-lg border border-border bg-secondary px-1 py-3 leading-tight">{row}</div>
            {[0, 1, 2, 3].map((col) => (
              <div
                key={col}
                className={`rounded-lg py-3 ${rowIndex === 2 && col === 1 ? "bg-primary font-semibold text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                {rowIndex === 2 && col === 1 ? "Q2" : ""}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
