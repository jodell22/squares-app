import { boolean, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core"
import type { Bucket } from "@/lib/scoring/types"
import type { LiveSituation } from "@/lib/providers/types"

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash"),
  googleSub: text("google_sub").unique(),
  image: text("image"),
  role: text("role").notNull().default("host"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const grids = pgTable("grids", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  hostId: text("host_id")
    .notNull()
    .references(() => users.id),
  ownershipBackfilled: boolean("ownership_backfilled").notNull().default(true),
  name: text("name").notNull(),
  rules: text("rules").notNull(),
  league: text("league").notNull(),
  eventId: text("event_id").notNull(),
  gameName: text("game_name").notNull(),
  kickoffAt: timestamp("kickoff_at", { withTimezone: true }),
  homeTeamId: text("home_team_id").notNull(),
  awayTeamId: text("away_team_id").notNull(),
  homeAbbr: text("home_abbr").notNull(),
  awayAbbr: text("away_abbr").notNull(),
  homeName: text("home_name").notNull(),
  awayName: text("away_name").notNull(),
  homeLogo: text("home_logo"),
  awayLogo: text("away_logo"),
  priceCents: integer("price_cents").notNull(),
  payouts: jsonb("payouts").$type<number[]>().notNull(),
  passwordHash: text("password_hash"),
  status: text("status").notNull().default("open"),
  bucketPreset: text("bucket_preset"),
  buckets: jsonb("buckets").$type<Bucket[]>().notNull(),
  rowBucketIds: jsonb("row_bucket_ids").$type<string[] | null>(),
  colBucketIds: jsonb("col_bucket_ids").$type<string[] | null>(),
  drawnAt: timestamp("drawn_at", { withTimezone: true }),
  homeScore: integer("home_score").notNull().default(0),
  awayScore: integer("away_score").notNull().default(0),
  homeLinescores: jsonb("home_linescores").$type<number[]>().notNull().default([]),
  awayLinescores: jsonb("away_linescores").$type<number[]>().notNull().default([]),
  gameState: text("game_state").notNull().default("pre"),
  gameStatusName: text("game_status_name").notNull().default("STATUS_SCHEDULED"),
  gamePeriod: integer("game_period").notNull().default(0),
  gameClock: text("game_clock"),
  gameDetail: text("game_detail"),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  syncError: text("sync_error"),
  homeColor: text("home_color"),
  homeAltColor: text("home_alt_color"),
  awayColor: text("away_color"),
  awayAltColor: text("away_alt_color"),
  maxSquaresPerPlayer: integer("max_squares_per_player"),
  onlyPaidSquaresWin: boolean("only_paid_squares_win").notNull().default(false),
  venmoHandle: text("venmo_handle"),
  cashappHandle: text("cashapp_handle"),
  paypalHandle: text("paypal_handle"),
  liveSituation: jsonb("live_situation").$type<LiveSituation | null>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const squares = pgTable(
  "squares",
  {
    id: text("id").primaryKey(),
    gridId: text("grid_id")
      .notNull()
      .references(() => grids.id, { onDelete: "cascade" }),
    row: integer("row").notNull(),
    col: integer("col").notNull(),
    playerName: text("player_name"),
    playerIcon: text("player_icon"),
    playerId: text("player_id"),
    paid: boolean("paid").notNull().default(false),
    claimToken: text("claim_token"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("squares_grid_row_col").on(table.gridId, table.row, table.col)],
)

export const scoringPlays = pgTable(
  "scoring_plays",
  {
    id: text("id").primaryKey(),
    gridId: text("grid_id")
      .notNull()
      .references(() => grids.id, { onDelete: "cascade" }),
    providerPlayId: text("provider_play_id").notNull(),
    period: integer("period").notNull(),
    clockSeconds: integer("clock_seconds").notNull(),
    sequence: integer("sequence").notNull(),
    side: text("side").notNull(),
    bucketId: text("bucket_id").notNull(),
    family: text("family").notNull(),
    yards: integer("yards"),
    points: integer("points").notNull(),
    text: text("text").notNull(),
    homeScore: integer("home_score").notNull(),
    awayScore: integer("away_score").notNull(),
  },
  (table) => [uniqueIndex("scoring_plays_grid_provider").on(table.gridId, table.providerPlayId)],
)

export const quarterResults = pgTable(
  "quarter_results",
  {
    id: text("id").primaryKey(),
    gridId: text("grid_id")
      .notNull()
      .references(() => grids.id, { onDelete: "cascade" }),
    period: integer("period").notNull(),
    homeBucketId: text("home_bucket_id").notNull(),
    awayBucketId: text("away_bucket_id").notNull(),
    row: integer("row"),
    col: integer("col"),
    homeScore: integer("home_score").notNull(),
    awayScore: integer("away_score").notNull(),
    official: boolean("official").notNull(),
    source: text("source").notNull().default("auto"),
  },
  (table) => [uniqueIndex("quarter_results_grid_period").on(table.gridId, table.period)],
)

export const paymentReports = pgTable(
  "payment_reports",
  {
    id: text("id").primaryKey(),
    gridId: text("grid_id")
      .notNull()
      .references(() => grids.id, { onDelete: "cascade" }),
    playerKey: text("player_key").notNull(),
    playerId: text("player_id"),
    playerName: text("player_name").notNull(),
    method: text("method").notNull(),
    payerHandle: text("payer_handle").notNull(),
    status: text("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("payment_reports_grid_player").on(table.gridId, table.playerKey)],
)

export const boardPlayers = pgTable("board_players", {
  id: text("id").primaryKey(),
  gridId: text("grid_id")
    .notNull()
    .references(() => grids.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  pinHash: text("pin_hash"),
  pinAttempts: integer("pin_attempts").notNull().default(0),
  pinLockedUntil: timestamp("pin_locked_until", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const playerSessions = pgTable("player_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  playerId: text("player_id")
    .notNull()
    .references(() => boardPlayers.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const playerSettlements = pgTable(
  "player_settlements",
  {
    id: text("id").primaryKey(),
    gridId: text("grid_id")
      .notNull()
      .references(() => grids.id, { onDelete: "cascade" }),
    playerKey: text("player_key").notNull(),
    payoutPaid: boolean("payout_paid").notNull().default(false),
    refundPaid: boolean("refund_paid").notNull().default(false),
  },
  (table) => [uniqueIndex("player_settlements_grid_player").on(table.gridId, table.playerKey)],
)

export type GridRow = typeof grids.$inferSelect
export type SquareRow = typeof squares.$inferSelect
export type PlayRow = typeof scoringPlays.$inferSelect
export type QuarterRow = typeof quarterResults.$inferSelect
export type PaymentRow = typeof paymentReports.$inferSelect
export type SettlementRow = typeof playerSettlements.$inferSelect
export type BoardPlayerRow = typeof boardPlayers.$inferSelect
