import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { callbackUrlFrom, getCurrentUser, setSessionCookie } from "@/lib/auth"
import { getDb } from "@/lib/db"
import { users } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

export const dynamic = "force-dynamic"

export default async function ContinuePage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; next?: string }>
}) {
  const params = await searchParams
  const nextPath = callbackUrlFrom(params)
  let user = await getCurrentUser()
  if (!user) {
    const session = await auth()
    const email = session?.user?.email?.toLowerCase()
    if (email) {
      const db = getDb()
      const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1)
      if (row) {
        await setSessionCookie(row.id, "host")
        user = row
      }
    }
  }
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(nextPath)}`)
  redirect(nextPath)
}
