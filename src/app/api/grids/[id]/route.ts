import { getCurrentUser } from "@/lib/auth"
import { ActionError, deleteGrid, ownedGrid, updateGrid } from "@/lib/grid-actions"
import { run } from "@/lib/http"
import { loadBoard } from "@/lib/load-board"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id } = await context.params
  return run(async () => {
    await ownedGrid(user.id, id)
    const board = await loadBoard({ id }, { sync: true })
    if (!board) throw new ActionError("Board not found.", 404)
    return board
  })
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id } = await context.params
  const body = await request.json()
  return run(() => updateGrid(user.id, id, body))
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id } = await context.params
  return run(() => deleteGrid(user.id, id))
}
