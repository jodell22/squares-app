ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS image text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS role text;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
UPDATE users SET role = 'host' WHERE role IS NULL;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'host';
CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users (google_sub) WHERE google_sub IS NOT NULL;
