import { claimFromSheet } from "@/lib/claim-flow"
import { run } from "@/lib/http"

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  const body = await request.json()
  return run(() => claimFromSheet(slug, body))
}
