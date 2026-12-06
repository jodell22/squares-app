import { ensureBootstrapHost, setSessionCookie } from "@/lib/auth"
import { registerHost } from "@/lib/grid-actions"
import { run } from "@/lib/http"

export async function POST(request: Request) {
  return run(async () => {
    await ensureBootstrapHost()
    const body = (await request.json()) as { email?: string; name?: string; password?: string }
    const id = await registerHost({
      email: body.email ?? "",
      name: body.name ?? "",
      password: body.password ?? "",
    })
    await setSessionCookie(id)
    return { ok: true }
  })
}
