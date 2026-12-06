import { and, eq, isNull, sql } from "drizzle-orm"
import { getDb } from "./db"
import { grids, squares } from "./db/schema"
import { cryptoRandomInt } from "./ids"
import { autoCloseDue } from "./money"
import { remapDrawnSquares } from "./game-sync"

function shuffle(ids: string[]): string[] {
  const copy = [...ids]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = cryptoRandomInt(index + 1)
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

/** Draw headers once. A second caller finds the row already filled and does nothing. */
export async function assignHeaders(gridId: string) {
  const db = getDb()
  const [grid] = await db.select().from(grids).where(eq(grids.id, gridId)).limit(1)
  if (!grid || grid.rowBucketIds) return
  const ids = grid.buckets.map((bucket) => bucket.id)
  await db
    .update(grids)
    .set({
      status: "drawn",
      rowBucketIds: shuffle(ids),
      colBucketIds: shuffle(ids),
      drawnAt: new Date(),
    })
    .where(and(eq(grids.id, gridId), isNull(grids.rowBucketIds)))
  await remapDrawnSquares(gridId)
}

export async function maybeAutoLockAndDraw(gridId: string) {
  const db = getDb()
  await db.execute(sql`
    UPDATE grids SET status = 'locked'
    WHERE id = ${gridId}
      AND status = 'open'
      AND (
        (SELECT count(*) FROM squares WHERE grid_id = ${gridId} AND player_name IS NOT NULL) >= 100
        OR (kickoff_at IS NOT NULL AND kickoff_at <= now() + interval '5 minutes')
      )
  `)
  const [grid] = await db.select().from(grids).where(eq(grids.id, gridId)).limit(1)
  if (!grid || grid.rowBucketIds || grid.status === "open") return
  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(squares)
    .where(and(eq(squares.gridId, gridId), sql`${squares.playerName} is not null`))
  const due = autoCloseDue({
    claimed: countRow?.count ?? 0,
    kickoffAt: grid.kickoffAt ? grid.kickoffAt.getTime() : null,
    now: Date.now(),
  })
  if (due) await assignHeaders(gridId)
}
