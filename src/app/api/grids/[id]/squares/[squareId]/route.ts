import { getCurrentUser } from "@/lib/auth"
import { editSquare, setSquarePaid } from "@/lib/grid-actions"
import { run } from "@/lib/http"

export async function PATCH(request: Request, context: { params: Promise<{ id: string; squareId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id, squareId } = await context.params
  const body = (await request.json()) as { paid?: boolean; name?: string; clear?: boolean }
  if (body.clear || typeof body.name === "string") {
    return run(() => editSquare(user.id, id, squareId, { name: body.name, paid: body.paid, clear: body.clear }))
  }
  return run(() => setSquarePaid(user.id, id, squareId, Boolean(body.paid)))
}
