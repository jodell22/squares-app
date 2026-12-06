CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text,
  google_sub text,
  image text,
  role text NOT NULL DEFAULT 'host',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS grids (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  host_id text NOT NULL REFERENCES users(id),
  name text NOT NULL,
  rules text NOT NULL,
  league text NOT NULL,
  event_id text NOT NULL,
  game_name text NOT NULL,
  kickoff_at timestamptz,
  home_team_id text NOT NULL,
  away_team_id text NOT NULL,
  home_abbr text NOT NULL,
  away_abbr text NOT NULL,
  home_name text NOT NULL,
  away_name text NOT NULL,
  home_logo text,
  away_logo text,
  price_cents integer NOT NULL,
  payouts jsonb NOT NULL,
  password_hash text,
  status text NOT NULL DEFAULT 'open',
  bucket_preset text,
  buckets jsonb NOT NULL,
  row_bucket_ids jsonb,
  col_bucket_ids jsonb,
  drawn_at timestamptz,
  home_score integer NOT NULL DEFAULT 0,
  away_score integer NOT NULL DEFAULT 0,
  home_linescores jsonb NOT NULL DEFAULT '[]'::jsonb,
  away_linescores jsonb NOT NULL DEFAULT '[]'::jsonb,
  game_state text NOT NULL DEFAULT 'pre',
  game_status_name text NOT NULL DEFAULT 'STATUS_SCHEDULED',
  game_period integer NOT NULL DEFAULT 0,
  game_clock text,
  game_detail text,
  last_synced_at timestamptz,
  sync_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS squares (
  id text PRIMARY KEY,
  grid_id text NOT NULL REFERENCES grids(id) ON DELETE CASCADE,
  row integer NOT NULL,
  col integer NOT NULL,
  player_name text,
  player_icon text,
  paid boolean NOT NULL DEFAULT false,
  claimed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS squares_grid_row_col ON squares (grid_id, row, col);

CREATE TABLE IF NOT EXISTS scoring_plays (
  id text PRIMARY KEY,
  grid_id text NOT NULL REFERENCES grids(id) ON DELETE CASCADE,
  provider_play_id text NOT NULL,
  period integer NOT NULL,
  clock_seconds integer NOT NULL,
  sequence integer NOT NULL,
  side text NOT NULL,
  bucket_id text NOT NULL,
  family text NOT NULL,
  yards integer,
  points integer NOT NULL,
  text text NOT NULL,
  home_score integer NOT NULL,
  away_score integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS scoring_plays_grid_provider ON scoring_plays (grid_id, provider_play_id);

CREATE TABLE IF NOT EXISTS quarter_results (
  id text PRIMARY KEY,
  grid_id text NOT NULL REFERENCES grids(id) ON DELETE CASCADE,
  period integer NOT NULL,
  home_bucket_id text NOT NULL,
  away_bucket_id text NOT NULL,
  row integer,
  col integer,
  home_score integer NOT NULL,
  away_score integer NOT NULL,
  official boolean NOT NULL,
  source text NOT NULL DEFAULT 'auto'
);

CREATE UNIQUE INDEX IF NOT EXISTS quarter_results_grid_period ON quarter_results (grid_id, period);
CREATE INDEX IF NOT EXISTS grids_host_id ON grids (host_id);
