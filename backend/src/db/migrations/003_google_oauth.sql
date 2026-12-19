-- CareSetu Phase 0.5B.1: Google OAuth 2.0 + PKCE + Account Linking Migration

ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_email TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS has_local_pin BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ALTER COLUMN pin_hash DROP NOT NULL;

CREATE TABLE IF NOT EXISTS oauth_transactions (
  state TEXT PRIMARY KEY,
  code_verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('login', 'link')),
  link_patient_id UUID REFERENCES users(id) ON DELETE CASCADE,
  redirect_to TEXT NOT NULL DEFAULT '/dashboard',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS oauth_exchange_codes (
  code TEXT PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE oauth_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE oauth_exchange_codes ENABLE ROW LEVEL SECURITY;
