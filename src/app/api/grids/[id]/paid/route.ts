import { getCurrentUser } from "@/lib/auth"
import { markClaimedPaid } from "@/lib/grid-actions"
import { run } from "@/lib/http"

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id } = await context.params
  return run(() => markClaimedPaid(user.id, id))
}
