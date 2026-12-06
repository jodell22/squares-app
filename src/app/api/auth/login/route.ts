import { ensureBootstrapHost, setSessionCookie } from "@/lib/auth"
import { loginHost } from "@/lib/grid-actions"
import { run } from "@/lib/http"

export async function POST(request: Request) {
  return run(async () => {
    await ensureBootstrapHost()
    const body = (await request.json()) as { email?: string; password?: string }
    const user = await loginHost(body.email ?? "", body.password ?? "")
    await setSessionCookie(user.id, user.role === "player" ? "player" : "host")
    return { ok: true, name: user.name }
  })
}
