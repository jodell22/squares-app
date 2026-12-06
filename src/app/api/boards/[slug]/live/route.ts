import { loadBoard } from "@/lib/load-board"

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  const board = await loadBoard({ slug }, { sync: true })
  if (!board) return Response.json({ error: "Board not found." }, { status: 404 })
  return Response.json(board)
}
