import { eq, or } from "drizzle-orm"
import { SignJWT, jwtVerify } from "jose"
import { cookies } from "next/headers"
import { getDb } from "./db"
import { users } from "./db/schema"
import { createId } from "./ids"
import { hashPassword } from "./password"

const COOKIE = "sp_session"

function secret() {
  const value = process.env.AUTH_SECRET
  if (!value || value.length < 16) {
    throw new Error("AUTH_SECRET must be set to a long random string")
  }
  return new TextEncoder().encode(value)
}

export type UserRole = "host" | "player"

export async function signSession(userId: string, role: UserRole = "host"): Promise<string> {
  return new SignJWT({ sub: userId, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret())
}

export async function readSessionUserId(token: string | undefined | null): Promise<string | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret())
    return typeof payload.sub === "string" ? payload.sub : null
  } catch {
    return null
  }
}

export async function setSessionCookie(userId: string, role: UserRole = "host") {
  const jar = await cookies()
  jar.set(COOKIE, await signSession(userId, role), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })
}

export async function clearSessionCookie() {
  const jar = await cookies()
  jar.delete(COOKIE)
  for (const name of [
    "authjs.session-token",
    "__Secure-authjs.session-token",
    "authjs.csrf-token",
    "__Host-authjs.csrf-token",
    "authjs.callback-url",
    "__Secure-authjs.callback-url",
  ]) {
    jar.delete(name)
  }
}

export async function getCurrentUser() {
  const jar = await cookies()
  const userId = await readSessionUserId(jar.get(COOKIE)?.value)
  if (!userId) return null
  const db = getDb()
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  return user ?? null
}

export async function ensureBootstrapHost() {
  const email = process.env.HOST_EMAIL?.trim().toLowerCase()
  const password = process.env.HOST_PASSWORD
  const name = process.env.HOST_NAME?.trim() || "Mitch"
  if (!email || !password) return
  const db = getDb()
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (existing) return
  await db.insert(users).values({
    id: createId(),
    email,
    name,
    passwordHash: await hashPassword(password),
    role: "host",
  })
}

export function hostEmails(): string[] {
  return [process.env.HOST_EMAIL, process.env.HOST_EMAILS]
    .flatMap((value) => (value ?? "").split(","))
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
}

export function googleCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.AUTH_GOOGLE_ID || ""
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || process.env.AUTH_GOOGLE_SECRET || ""
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) }
}

/** Local stand-in used when Google credentials are not set. Never enabled in production. */
export function devGoogleFallbackEnabled() {
  return process.env.NODE_ENV !== "production" && !googleCredentials().configured
}

/** Any signed-in person can own boards. HOST_EMAIL(S) is an optional super-admin, not a gate. */
export async function roleForEmail(email: string): Promise<UserRole> {
  if (!email.trim()) return "host"
  return "host"
}

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false
  return hostEmails().includes(email.trim().toLowerCase())
}

export async function upsertGoogleUser(input: { sub: string; email: string; name: string; image?: string | null }) {
  const email = input.email.trim().toLowerCase()
  const db = getDb()
  const [existing] = await db
    .select()
    .from(users)
    .where(or(eq(users.googleSub, input.sub), eq(users.email, email)))
    .limit(1)
  const role = await roleForEmail(email)
  const name = input.name.trim() || email.split("@")[0] || "Player"
  if (existing) {
    const nextRole: UserRole = "host"
    await db
      .update(users)
      .set({ googleSub: input.sub, name, image: input.image ?? existing.image, role: nextRole })
      .where(eq(users.id, existing.id))
    return { id: existing.id, email, name, role: nextRole }
  }
  const id = createId()
  await db.insert(users).values({
    id,
    email,
    name,
    passwordHash: null,
    googleSub: input.sub,
    image: input.image ?? null,
    role,
  })
  return { id, email, name, role }
}

export function callbackUrlFrom(params: { callbackUrl?: string; next?: string }): string {
  return safeNextPath(params.callbackUrl || params.next, "/host")
}

export function safeNextPath(value: string | null | undefined, fallback = "/host"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("://") || value.startsWith("/login")) {
    return fallback
  }
  return value
}

export { COOKIE }
