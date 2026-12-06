import { getCurrentUser } from "@/lib/auth"
import { syncGridById } from "@/lib/game-sync"
import { ActionError, ownedGrid } from "@/lib/grid-actions"
import { run } from "@/lib/http"
import { loadBoard } from "@/lib/load-board"

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id } = await context.params
  return run(async () => {
    await ownedGrid(user.id, id)
    await syncGridById(id, { force: true })
    const board = await loadBoard({ id })
    if (!board) throw new ActionError("Board not found.", 404)
    return board
  })
}
