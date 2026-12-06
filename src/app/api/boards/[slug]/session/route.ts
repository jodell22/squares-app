import { sessionPlayer } from "@/lib/players"
import { run } from "@/lib/http"

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  const body = (await request.json()) as { token?: string }
  return run(() => sessionPlayer(slug, body.token ?? ""))
}
