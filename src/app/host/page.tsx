import Link from "next/link"
import { SiteHeader } from "@/components/site-header"
import { buttonVariants } from "@/components/ui/button"
import { getCurrentUser, isSuperAdminEmail } from "@/lib/auth"
import { listBoardsForUser } from "@/lib/grid-actions"
import { SignOut } from "@/components/sign-out"
import { formatKickoff } from "@/lib/api-client"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function HostHome() {
  const user = await getCurrentUser()
  if (!user) redirect("/login?callbackUrl=/host")
  const superAdmin = isSuperAdminEmail(user.email)
  const mine = await listBoardsForUser(user)
  return (
    <div>
      <SiteHeader>
        <span className="hidden text-sm text-muted-foreground sm:inline">{user.name}</span>
        <Link href="/host/grids/new" className={buttonVariants({ className: "h-10 px-4" })}>
          New board
        </Link>
      </SiteHeader>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="font-heading text-4xl tracking-tight">Your boards</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {superAdmin
            ? "You’re a super-admin, so this list includes every board. Everyone else only sees the boards they created."
            : "These are the boards you created. Lock them, draw the headers, and mark who has paid."}
        </p>
        {mine.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center">
            <p className="font-heading text-2xl">No boards yet.</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">The group chat is going to ask. Put the link up before they do.</p>
            <Link href="/host/grids/new" className={buttonVariants({ className: "mt-4 h-10 px-4" })}>
              Create the first board
            </Link>
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {mine.map((grid) => (
              <li key={grid.id}>
                <Link href={`/host/grids/${grid.id}`} className="block rounded-2xl border border-border bg-card px-4 py-3 hover:border-primary">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-medium">{grid.name}</div>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">{grid.status}</span>
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {grid.awayAbbr} at {grid.homeAbbr} · {formatKickoff(grid.kickoffAt ? grid.kickoffAt.toISOString() : null)} · {grid.gameDetail || "Not started"}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-8">
          <SignOut />
        </div>
      </main>
    </div>
  )
}
