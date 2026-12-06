ALTER TABLE grids ADD COLUMN IF NOT EXISTS home_color text;
ALTER TABLE grids ADD COLUMN IF NOT EXISTS home_alt_color text;
ALTER TABLE grids ADD COLUMN IF NOT EXISTS away_color text;
ALTER TABLE grids ADD COLUMN IF NOT EXISTS away_alt_color text;
ALTER TABLE grids ADD COLUMN IF NOT EXISTS max_squares_per_player integer;
ALTER TABLE grids ADD COLUMN IF NOT EXISTS only_paid_squares_win boolean NOT NULL DEFAULT false;
ALTER TABLE grids ADD COLUMN IF NOT EXISTS venmo_handle text;
ALTER TABLE grids ADD COLUMN IF NOT EXISTS cashapp_handle text;
ALTER TABLE grids ADD COLUMN IF NOT EXISTS paypal_handle text;
ALTER TABLE grids ADD COLUMN IF NOT EXISTS live_situation jsonb;

ALTER TABLE squares ADD COLUMN IF NOT EXISTS claim_token text;

CREATE TABLE IF NOT EXISTS payment_reports (
  id text PRIMARY KEY,
  grid_id text NOT NULL REFERENCES grids(id) ON DELETE CASCADE,
  player_key text NOT NULL,
  player_name text NOT NULL,
  method text NOT NULL,
  payer_handle text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS payment_reports_grid_player ON payment_reports (grid_id, player_key);

CREATE TABLE IF NOT EXISTS player_settlements (
  id text PRIMARY KEY,
  grid_id text NOT NULL REFERENCES grids(id) ON DELETE CASCADE,
  player_key text NOT NULL,
  payout_paid boolean NOT NULL DEFAULT false,
  refund_paid boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS player_settlements_grid_player ON player_settlements (grid_id, player_key);
