import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { AccountMenu } from "@/components/account-menu"
import { PlayerBoard } from "@/components/player-board"
import { SiteHeader } from "@/components/site-header"
import { getCurrentUser } from "@/lib/auth"
import { loadBoard } from "@/lib/load-board"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const board = await loadBoard({ slug })
  if (!board) return { title: "Board" }
  return { title: board.name, description: `${board.away.name} at ${board.home.name}` }
}

export default async function BoardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [board, user] = await Promise.all([loadBoard({ slug }, { sync: true }), getCurrentUser()])
  if (!board) notFound()
  return (
    <div>
      <SiteHeader>
        <AccountMenu nextPath={`/g/${slug}`} />
      </SiteHeader>
      <PlayerBoard initial={board} accountName={user?.name ?? null} />
    </div>
  )
}
