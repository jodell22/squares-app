import { afterAll, beforeAll, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { getDb, getSql } from "@/lib/db"
import { users } from "@/lib/db/schema"
import { isSuperAdminEmail, roleForEmail, upsertGoogleUser } from "@/lib/auth"
import { readFileSync } from "node:fs"

beforeAll(async () => {
  const postgres = (await import("postgres")).default
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} })
  const init = readFileSync(new URL("../drizzle/0000_init.sql", import.meta.url), "utf8")
  const google = readFileSync(new URL("../drizzle/0001_google_auth.sql", import.meta.url), "utf8")
  await sql.unsafe(init)
  await sql.unsafe(google)
  await sql`truncate table quarter_results, scoring_plays, squares, grids, users cascade`
  await sql.end()
})

afterAll(async () => {
  await getSql().end({ timeout: 1 })
})

it("lets every Google account own boards, and treats HOST_EMAIL as a super-admin", async () => {
  const previous = process.env.HOST_EMAIL
  const previousList = process.env.HOST_EMAILS
  delete process.env.HOST_EMAIL
  delete process.env.HOST_EMAILS
  const host = await upsertGoogleUser({ sub: "google-mitch", email: "mitch@example.com", name: "Mitch" })
  expect(host.role).toBe("host")
  const player = await upsertGoogleUser({ sub: "google-priya", email: "priya@example.com", name: "Priya" })
  expect(player.role).toBe("host")
  expect(await roleForEmail("priya@example.com")).toBe("host")
  expect(isSuperAdminEmail("mitch@example.com")).toBe(false)
  process.env.HOST_EMAIL = "mitch@example.com"
  expect(isSuperAdminEmail("mitch@example.com")).toBe(true)
  expect(isSuperAdminEmail("priya@example.com")).toBe(false)
  if (previous === undefined) delete process.env.HOST_EMAIL
  else process.env.HOST_EMAIL = previous
  if (previousList === undefined) delete process.env.HOST_EMAILS
  else process.env.HOST_EMAILS = previousList
  const again = await upsertGoogleUser({ sub: "google-mitch", email: "mitch@example.com", name: "Mitch H." })
  expect(again.id).toBe(host.id)
  expect(again.role).toBe("host")
  const db = getDb()
  const rows = await db.select().from(users).where(eq(users.email, "priya@example.com"))
  expect(rows[0]?.passwordHash).toBeNull()
  expect(rows[0]?.googleSub).toBe("google-priya")
})
