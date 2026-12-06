import { readdirSync, readFileSync } from "node:fs"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { eq } from "drizzle-orm"
import { getDb, getSql } from "@/lib/db"
import { grids, squares } from "@/lib/db/schema"
import { signSession, upsertGoogleUser } from "@/lib/auth"
import { ActionError, claimSquare, createGrid, deleteGrid, listBoardsForUser, lockGrid, setSquarePaid } from "@/lib/grid-actions"
import { loadBoard } from "@/lib/load-board"
import { joinPlayer } from "@/lib/players"
import { GET as getGrid } from "@/app/api/grids/[id]/route"
import { GET as getPlayers } from "@/app/api/grids/[id]/players/route"
import { POST as syncGrid } from "@/app/api/grids/[id]/sync/route"
import { POST as lockRoute } from "@/app/api/grids/[id]/lock/route"
import type { ProviderGame } from "@/lib/providers/types"

const session = vi.hoisted(() => ({ token: undefined as string | undefined }))

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sp_session" && session.token ? { value: session.token } : undefined),
    set: () => {},
    delete: () => {},
  }),
}))

const scheduled: ProviderGame = {
  eventId: "401671889",
  name: "Kansas City Chiefs at Philadelphia Eagles",
  start: "2025-02-09T23:30:00Z",
  status: { state: "pre", name: "STATUS_SCHEDULED", period: 0, clock: null, detail: "Scheduled", completed: false },
  home: { id: "21", abbreviation: "PHI", displayName: "Philadelphia Eagles", logo: null, score: 0, linescores: [] },
  away: { id: "12", abbreviation: "KC", displayName: "Kansas City Chiefs", logo: null, score: 0, linescores: [] },
  plays: [],
}

beforeAll(async () => {
  process.env.AUTH_SECRET ||= "test-secret-at-least-16"
  const postgres = (await import("postgres")).default
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} })
  const files = readdirSync(new URL("../drizzle", import.meta.url))
    .filter((name) => name.endsWith(".sql"))
    .sort()
  for (const name of files) {
    await sql`SELECT set_config('app.host_email', ${""}, false)`
    await sql.unsafe(readFileSync(new URL(`../drizzle/${name}`, import.meta.url), "utf8"))
  }
  await sql`truncate table quarter_results, scoring_plays, squares, grids, users cascade`
  await sql.end()
})

afterAll(async () => {
  await getSql().end({ timeout: 1 })
})

it("lets a new user create a board, blocks the other user, and still allows an anonymous claim", async () => {
  delete process.env.HOST_EMAIL
  delete process.env.HOST_EMAILS
  const alice = await upsertGoogleUser({ sub: "google-alice", email: "alice@example.com", name: "Alice" })
  const bob = await upsertGoogleUser({ sub: "google-bob", email: "bob@example.com", name: "Bob" })
  const created = await createGrid(
    alice.id,
    {
      name: "Alice's Sunday board",
      rules: "Ten dollars a square. Latest kind of score wins each quarter.",
      league: "nfl",
      eventId: scheduled.eventId,
      priceDollars: 10,
      payouts: [20, 20, 20, 40],
      bucketPreset: "tuned",
    },
    { game: scheduled },
  )
  const db = getDb()
  const [owned] = await db.select().from(grids).where(eq(grids.id, created.id))
  expect(owned?.hostId).toBe(alice.id)

  const denied = await lockGrid(bob.id, created.id).then(
    () => null,
    (error: unknown) => error,
  )
  expect(denied).toBeInstanceOf(ActionError)
  expect((denied as ActionError).status).toBe(403)
  expect((denied as ActionError).message).toContain("someone else")

  const joined = await joinPlayer(created.slug, { name: "Sam", pin: "1234" })
  const claim = await claimSquare(created.slug, { row: 0, col: 0, token: joined.token })
  expect(claim.name).toBe("Sam")
  const [square] = await db.select().from(squares).where(eq(squares.id, claim.squareId))
  expect(square?.playerName).toBe("Sam")
  expect(square?.gridId).toBe(created.id)
})

it("assigns pre-existing boards to HOST_EMAIL once, and does not take boards created later", async () => {
  const postgres = (await import("postgres")).default
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} })
  const mitch = await upsertGoogleUser({ sub: "google-mitch-owner", email: "mitch@example.com", name: "Mitch" })
  const carol = await upsertGoogleUser({ sub: "google-carol", email: "carol@example.com", name: "Carol" })
  const oldBoard = await createGrid(
    carol.id,
    {
      name: "Old pool",
      rules: "This board existed before ownership was backfilled.",
      league: "nfl",
      eventId: scheduled.eventId,
      priceDollars: 5,
      payouts: [25, 25, 25, 25],
      bucketPreset: "tuned",
    },
    { game: scheduled },
  )
  await sql`UPDATE grids SET ownership_backfilled = false WHERE id = ${oldBoard.id}`
  await sql`SELECT set_config('app.host_email', ${"mitch@example.com"}, false)`
  const migration = readFileSync(new URL("../drizzle/0002_board_ownership.sql", import.meta.url), "utf8")
  await sql.unsafe(migration)
  await sql.unsafe(migration)
  const db = getDb()
  const [moved] = await db.select().from(grids).where(eq(grids.id, oldBoard.id))
  expect(moved?.hostId).toBe(mitch.id)
  expect(moved?.ownershipBackfilled).toBe(true)

  const later = await createGrid(
    carol.id,
    {
      name: "Carol's new board",
      rules: "Created after the ownership migration, so it stays with Carol.",
      league: "nfl",
      eventId: scheduled.eventId,
      priceDollars: 5,
      payouts: [25, 25, 25, 25],
      bucketPreset: "tuned",
    },
    { game: scheduled },
  )
  await sql.unsafe(migration)
  const [stayed] = await db.select().from(grids).where(eq(grids.id, later.id))
  expect(stayed?.hostId).toBe(carol.id)
  await sql.end()
})

function boardInput(name: string, rules: string) {
  return {
    name,
    rules,
    league: "nfl",
    eventId: scheduled.eventId,
    priceDollars: 10,
    payouts: [25, 25, 25, 25],
    bucketPreset: "tuned",
  }
}

async function asUser(userId: string | null) {
  session.token = userId ? await signSession(userId) : undefined
}

function gridContext(id: string) {
  return { params: Promise.resolve({ id }) }
}

it("shows an admin only their boards, lets the super-admin see every board, and leaves the public link open", async () => {
  const previous = process.env.HOST_EMAIL
  const previousList = process.env.HOST_EMAILS
  delete process.env.HOST_EMAIL
  delete process.env.HOST_EMAILS
  try {
    const dana = await upsertGoogleUser({ sub: "google-dana", email: "dana@example.com", name: "Dana" })
    const eli = await upsertGoogleUser({ sub: "google-eli", email: "eli@example.com", name: "Eli" })
    const james = await upsertGoogleUser({ sub: "google-james", email: "james@example.com", name: "James" })
    const danaBoard = await createGrid(
      dana.id,
      boardInput("Dana's board", "Dana's house rules for this game."),
      { game: scheduled },
    )
    const eliBoard = await createGrid(
      eli.id,
      boardInput("Eli's board", "Eli's house rules for this game."),
      { game: scheduled },
    )

    const danaList = await listBoardsForUser(dana)
    expect(danaList.map((board) => board.id)).toEqual([danaBoard.id])
    const eliList = await listBoardsForUser(eli)
    expect(eliList.map((board) => board.id)).toEqual([eliBoard.id])

    const db = getDb()
    const [before] = await db.select().from(grids).where(eq(grids.id, danaBoard.id))
    const requestFor = (path: string, method = "GET") => new Request(`http://127.0.0.1${path}`, { method })

    await asUser(null)
    const anonymous = await getGrid(requestFor(`/api/grids/${danaBoard.id}`), gridContext(danaBoard.id))
    expect(anonymous.status).toBe(401)

    await asUser(eli.id)
    const denied = [
      await getGrid(requestFor(`/api/grids/${danaBoard.id}`), gridContext(danaBoard.id)),
      await syncGrid(requestFor(`/api/grids/${danaBoard.id}/sync`, "POST"), gridContext(danaBoard.id)),
      await getPlayers(requestFor(`/api/grids/${danaBoard.id}/players`), gridContext(danaBoard.id)),
      await lockRoute(requestFor(`/api/grids/${danaBoard.id}/lock`, "POST"), gridContext(danaBoard.id)),
    ]
    for (const response of denied) {
      expect(response.status).toBe(403)
      const body = (await response.json()) as { error?: string }
      expect(body.error).toMatch(/someone else/)
      expect(JSON.stringify(body)).not.toContain(danaBoard.slug)
    }

    const [untouched] = await db.select().from(grids).where(eq(grids.id, danaBoard.id))
    expect(untouched?.hostId).toBe(dana.id)
    expect(untouched?.status).toBe(before?.status)
    expect(untouched?.lastSyncedAt?.toISOString() ?? null).toBe(before?.lastSyncedAt?.toISOString() ?? null)

    await asUser(dana.id)
    const own = await getGrid(requestFor(`/api/grids/${danaBoard.id}`), gridContext(danaBoard.id))
    expect(own.status).toBe(200)
    const ownBody = (await own.json()) as { id: string; slug: string }
    expect(ownBody.id).toBe(danaBoard.id)
    expect(ownBody.slug).toBe(danaBoard.slug)

    process.env.HOST_EMAIL = james.email
    const every = await listBoardsForUser(james)
    expect(every.map((board) => board.id)).toEqual(expect.arrayContaining([danaBoard.id, eliBoard.id]))
    await asUser(james.id)
    const elevated = await getGrid(requestFor(`/api/grids/${eliBoard.id}`), gridContext(eliBoard.id))
    expect(elevated.status).toBe(200)
    const elevatedBody = (await elevated.json()) as { id: string }
    expect(elevatedBody.id).toBe(eliBoard.id)

    const publicBoard = await loadBoard({ slug: danaBoard.slug })
    expect(publicBoard?.name).toBe("Dana's board")
    expect(publicBoard?.slug).toBe(danaBoard.slug)
    const joined = await joinPlayer(eliBoard.slug, { name: "Pat", pin: "2468" })
    expect(joined.player.name).toBe("Pat")

    const [square] = await db.select().from(squares).where(eq(squares.gridId, eliBoard.id)).limit(1)
    expect(square).toBeTruthy()
    const blocked = await setSquarePaid(dana.id, eliBoard.id, square!.id, true).then(
      () => null,
      (error: unknown) => error,
    )
    expect(blocked).toBeInstanceOf(ActionError)
    expect((blocked as ActionError).status).toBe(403)
    await setSquarePaid(james.id, eliBoard.id, square!.id, true)
    const [paid] = await db.select().from(squares).where(eq(squares.id, square!.id))
    expect(paid?.paid).toBe(true)

    const removed = await deleteGrid(dana.id, eliBoard.id).then(
      () => null,
      (error: unknown) => error,
    )
    expect(removed).toBeInstanceOf(ActionError)
    expect((removed as ActionError).status).toBe(403)
    const [kept] = await db.select().from(grids).where(eq(grids.id, eliBoard.id))
    expect(kept?.hostId).toBe(eli.id)
  } finally {
    session.token = undefined
    if (previous === undefined) delete process.env.HOST_EMAIL
    else process.env.HOST_EMAIL = previous
    if (previousList === undefined) delete process.env.HOST_EMAILS
    else process.env.HOST_EMAILS = previousList
  }
})
