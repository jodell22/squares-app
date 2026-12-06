-- Board owner is grids.host_id. This migration is safe to run more than once.
-- Existing rows are marked not-yet-backfilled. New rows default to already settled
-- so a later run cannot steal boards created after this migration.
-- scripts/migrate.mjs sets app.host_email from HOST_EMAIL before applying this file.
-- If that user does not exist yet, pending rows stay pending for the next run.

ALTER TABLE grids ADD COLUMN IF NOT EXISTS ownership_backfilled boolean;
UPDATE grids SET ownership_backfilled = false WHERE ownership_backfilled IS NULL;
ALTER TABLE grids ALTER COLUMN ownership_backfilled SET DEFAULT true;

DO $$
DECLARE
  owner_email text := NULLIF(current_setting('app.host_email', true), '');
  owner_id text;
BEGIN
  IF owner_email IS NULL THEN
    RETURN;
  END IF;
  SELECT id INTO owner_id FROM users WHERE lower(email) = lower(owner_email) LIMIT 1;
  IF owner_id IS NULL THEN
    RETURN;
  END IF;
  UPDATE grids
  SET host_id = owner_id, ownership_backfilled = true
  WHERE ownership_backfilled IS NOT TRUE;
END $$;
