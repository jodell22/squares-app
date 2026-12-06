import { getCurrentUser } from "@/lib/auth"
import { setManualQuarter } from "@/lib/grid-actions"
import { run } from "@/lib/http"

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id } = await context.params
  const body = await request.json()
  return run(() => setManualQuarter(user.id, id, body))
}
