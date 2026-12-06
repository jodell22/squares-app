import { getCurrentUser } from "@/lib/auth"
import { ownedGrid } from "@/lib/grid-actions"
import { run } from "@/lib/http"
import { listPlayersForHost, mergePlayers, renamePlayer, resetPlayerPin } from "@/lib/players"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id } = await context.params
  return run(async () => {
    await ownedGrid(user.id, id)
    return listPlayersForHost(id)
  })
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id } = await context.params
  const body = (await request.json()) as { action?: string; playerId?: string; name?: string; pin?: string; intoId?: string }
  const allow = () => ownedGrid(user.id, id)
  if (body.action === "rename" && body.playerId && body.name) return run(() => renamePlayer(allow, id, body.playerId!, body.name!))
  if (body.action === "pin" && body.playerId && body.pin) return run(() => resetPlayerPin(allow, id, body.playerId!, body.pin!))
  if (body.action === "merge" && body.playerId && body.intoId) return run(() => mergePlayers(allow, id, body.playerId!, body.intoId!))
  return Response.json({ error: "Say what to change." }, { status: 400 })
}
