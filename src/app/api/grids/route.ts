import { getCurrentUser } from "@/lib/auth"
import { createGrid } from "@/lib/grid-actions"
import { run } from "@/lib/http"

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const body = await request.json()
  return run(() => createGrid(user.id, body))
}
