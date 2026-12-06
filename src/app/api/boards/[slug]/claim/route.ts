import { claimSquare } from "@/lib/grid-actions"
import { run } from "@/lib/http"

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  const body = await request.json()
  return run(() => claimSquare(slug, body))
}
