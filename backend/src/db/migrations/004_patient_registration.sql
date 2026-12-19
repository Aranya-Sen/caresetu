-- CareSetu Migration 004: Patient Self-Registration Metadata
-- Adds email_verified flag for locally registered accounts while preserving existing OAuth and demo accounts.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_lower_email_unique
  ON users (LOWER(email))
  WHERE email IS NOT NULL;
