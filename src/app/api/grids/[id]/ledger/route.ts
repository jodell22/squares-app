import { getCurrentUser } from "@/lib/auth"
import { setPaymentStatus, setSettlementFlag } from "@/lib/grid-actions"
import { run } from "@/lib/http"

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { id } = await context.params
  const body = (await request.json()) as {
    playerKey: string
    confirmed?: boolean
    kind?: "payout" | "refund"
    value?: boolean
  }
  if (body.kind === "payout" || body.kind === "refund") {
    return run(() => setSettlementFlag(user.id, id, body.playerKey, body.kind as "payout" | "refund", Boolean(body.value)))
  }
  return run(() => setPaymentStatus(user.id, id, body.playerKey, Boolean(body.confirmed)))
}
