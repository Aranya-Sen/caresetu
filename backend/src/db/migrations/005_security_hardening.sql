-- CareSetu Migration 005: Database Security Hardening
-- 1. Ensures case-insensitive unique email index targets users.email (not google_email).
-- 2. Revokes unnecessary TRUNCATE, TRIGGER, and REFERENCES privileges from anon and authenticated roles.

DROP INDEX IF EXISTS idx_users_lower_email_unique;

CREATE UNIQUE INDEX idx_users_lower_email_unique
  ON users (LOWER(email))
  WHERE email IS NOT NULL;

REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
