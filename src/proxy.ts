import { jwtVerify } from "jose"
import { NextResponse, type NextRequest } from "next/server"

function loginRedirect(request: NextRequest) {
  const login = new URL("/login", request.url)
  const callbackUrl = `${request.nextUrl.pathname}${request.nextUrl.search}`
  login.searchParams.set("callbackUrl", callbackUrl)
  return NextResponse.redirect(login)
}

export async function proxy(request: NextRequest) {
  const token = request.cookies.get("sp_session")?.value
  const secret = process.env.AUTH_SECRET
  if (!token || !secret) return loginRedirect(request)
  try {
    await jwtVerify(token, new TextEncoder().encode(secret))
    return NextResponse.next()
  } catch {
    return loginRedirect(request)
  }
}

export const config = {
  matcher: ["/host/:path*"],
}
