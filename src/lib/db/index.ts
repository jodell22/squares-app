import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema"

type Sql = ReturnType<typeof postgres>

const globalForDb = globalThis as unknown as { scoringPlaysSql?: Sql }

export function getSql(): Sql {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("DATABASE_URL is not set")
  if (!globalForDb.scoringPlaysSql) {
    globalForDb.scoringPlaysSql = postgres(url, { max: 8, prepare: false })
  }
  return globalForDb.scoringPlaysSql
}

export function getDb() {
  return drizzle(getSql(), { schema })
}

export type Db = ReturnType<typeof getDb>
