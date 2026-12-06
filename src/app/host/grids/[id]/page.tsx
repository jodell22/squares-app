import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { eq } from "drizzle-orm"
import { HostConsole } from "@/components/host-console"
import { SiteHeader } from "@/components/site-header"
import { buttonVariants } from "@/components/ui/button"
import { getCurrentUser } from "@/lib/auth"
import { getDb } from "@/lib/db"
import { grids } from "@/lib/db/schema"
import { syncGridById } from "@/lib/game-sync"
import { userCanManageBoard } from "@/lib/grid-actions"
import { loadBoard } from "@/lib/load-board"
import { publicAppUrl } from "@/lib/public-url"

export const dynamic = "force-dynamic"

export default async function HostGridPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  const { id } = await params
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(`/host/grids/${id}`)}`)
  const db = getDb()
  const [grid] = await db.select().from(grids).where(eq(grids.id, id)).limit(1)
  if (!grid) notFound()
  if (!(await userCanManageBoard(user.id, grid.hostId))) {
    return (
      <div>
        <SiteHeader />
        <main className="mx-auto max-w-lg px-4 py-16">
          <h1 className="font-heading text-4xl tracking-tight">This board belongs to someone else.</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Only the owner can lock it, draw the headers, or mark payments. Players don’t need an account. The share link is open.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/g/${grid.slug}`} className={buttonVariants({ className: "h-10 px-4" })}>
              Open the share link
            </Link>
            <Link href="/host" className={buttonVariants({ variant: "outline", className: "h-10 px-4" })}>
              Your boards
            </Link>
          </div>
        </main>
      </div>
    )
  }
  await syncGridById(id)
  const board = await loadBoard({ id })
  if (!board) notFound()
  return (
    <div>
      <SiteHeader />
      <HostConsole initial={board} canonicalBase={publicAppUrl()} />
    </div>
  )
}
