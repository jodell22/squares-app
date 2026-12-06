CREATE TABLE IF NOT EXISTS board_players (
  id text PRIMARY KEY,
  grid_id text NOT NULL REFERENCES grids(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  pin_hash text,
  pin_attempts integer NOT NULL DEFAULT 0,
  pin_locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS board_players_grid_name ON board_players (grid_id, (lower(btrim(display_name))));

CREATE TABLE IF NOT EXISTS player_sessions (
  token_hash text PRIMARY KEY,
  player_id text NOT NULL REFERENCES board_players(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE squares ADD COLUMN IF NOT EXISTS player_id text REFERENCES board_players(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS squares_player_id ON squares (player_id);

ALTER TABLE payment_reports ADD COLUMN IF NOT EXISTS player_id text REFERENCES board_players(id) ON DELETE SET NULL;

INSERT INTO board_players (id, grid_id, display_name)
SELECT
  substr(md5(s.grid_id || ':' || lower(btrim(s.player_name))), 1, 24),
  s.grid_id,
  min(btrim(s.player_name))
FROM squares s
WHERE s.player_name IS NOT NULL AND length(btrim(s.player_name)) > 0
GROUP BY s.grid_id, lower(btrim(s.player_name))
ON CONFLICT (grid_id, (lower(btrim(display_name)))) DO NOTHING;

UPDATE squares s
SET player_id = p.id
FROM board_players p
WHERE s.grid_id = p.grid_id
  AND s.player_id IS NULL
  AND s.player_name IS NOT NULL
  AND lower(btrim(s.player_name)) = lower(btrim(p.display_name));

UPDATE payment_reports r
SET player_id = p.id,
    player_key = p.id
FROM board_players p
WHERE r.grid_id = p.grid_id
  AND r.player_id IS NULL
  AND r.player_key = lower(btrim(p.display_name));

UPDATE player_settlements s
SET player_key = p.id
FROM board_players p
WHERE s.grid_id = p.grid_id
  AND s.player_key = lower(btrim(p.display_name));
