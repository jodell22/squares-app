import { readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import postgres from "postgres"

const url = process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL is required")
  process.exit(1)
}

const dir = join(dirname(fileURLToPath(import.meta.url)), "../drizzle")
const files = readdirSync(dir)
  .filter((name) => name.endsWith(".sql"))
  .sort()

const sql = postgres(url, { max: 1, onnotice: () => {} })
const hostEmail = process.env.HOST_EMAIL?.trim().toLowerCase() ?? ""
await sql`SELECT set_config('app.host_email', ${hostEmail}, false)`
for (const name of files) {
  await sql.unsafe(readFileSync(join(dir, name), "utf8"))
  console.log(`applied ${name}`)
}
await sql.end()
console.log("Database schema is up to date.")
