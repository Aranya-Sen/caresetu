import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import type { Pool } from "pg";
import { config } from "../config.js";
import { withTransaction } from "../db/postgres.js";
import { HttpError } from "../middleware/auth.js";

export interface VerifiedGoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export type GoogleCodeExchanger = (opts: {
  code: string;
  codeVerifier: string;
  expectedNonce: string;
}) => Promise<VerifiedGoogleIdentity>;

function base64UrlSha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("base64url");
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(config.googleClientId && config.googleClientSecret);
}

/**
 * Default server-side Google OAuth 2.0 code exchange + ID token verification.
 * Validates issuer, audience, expiration, nonce, and email_verified.
 */
export async function exchangeAndVerifyGoogleCode(opts: {
  code: string;
  codeVerifier: string;
  expectedNonce: string;
}): Promise<VerifiedGoogleIdentity> {
  if (!isGoogleOAuthConfigured()) {
    throw new HttpError(
      503,
      "google_oauth_unconfigured",
      "Google OAuth is not configured on this server."
    );
  }

  const client = new OAuth2Client(
    config.googleClientId,
    config.googleClientSecret,
    config.googleRedirectUri
  );

  const { tokens } = await client.getToken({
    code: opts.code,
    codeVerifier: opts.codeVerifier,
    redirect_uri: config.googleRedirectUri,
  });

  if (!tokens.id_token) {
    throw new HttpError(401, "invalid_google_token", "Google did not return an ID token.");
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: config.googleClientId,
  });

  const payload = ticket.getPayload();
  if (!payload || !payload.sub || !payload.email) {
    throw new HttpError(401, "invalid_google_payload", "Google ID token missing required claims.");
  }

  if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") {
    throw new HttpError(401, "invalid_issuer", "Untrusted Google token issuer.");
  }

  if (payload.nonce !== opts.expectedNonce) {
    throw new HttpError(401, "invalid_nonce", "OIDC nonce mismatch.");
  }

  if (!payload.email_verified) {
    throw new HttpError(403, "unverified_email", "Google account email must be verified.");
  }

  return {
    sub: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    name: payload.name?.trim() || "CareSetu Patient",
  };
}

export async function createOAuthTransaction(
  pool: Pool,
  opts: { mode: "login" | "link"; linkPatientId?: string; redirectTo?: string }
): Promise<{ authUrl: string; state: string }> {
  const state = crypto.randomBytes(24).toString("base64url");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = base64UrlSha256(codeVerifier);
  const nonce = crypto.randomBytes(24).toString("base64url");
  const safeRedirect =
    opts.redirectTo && opts.redirectTo.startsWith("/") && !opts.redirectTo.startsWith("//")
      ? opts.redirectTo
      : "/dashboard";

  await pool.query(
    `INSERT INTO oauth_transactions (state, code_verifier, nonce, mode, link_patient_id, redirect_to, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW() + INTERVAL '10 minutes')`,
    [state, codeVerifier, nonce, opts.mode, opts.linkPatientId ?? null, safeRedirect]
  );

  const params = new URLSearchParams({
    client_id: config.googleClientId || "unconfigured",
    redirect_uri: config.googleRedirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });

  return {
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    state,
  };
}

export interface LinkTokenPayload {
  purpose: "google_link";
  googleSub: string;
  googleEmail: string;
}

export function signGoogleLinkToken(googleSub: string, googleEmail: string): string {
  return jwt.sign(
    { purpose: "google_link", googleSub, googleEmail } satisfies LinkTokenPayload,
    config.jwtSecret,
    { expiresIn: "10m" }
  );
}

export function verifyGoogleLinkToken(token: string): LinkTokenPayload {
  const decoded = jwt.verify(token, config.jwtSecret) as LinkTokenPayload;
  if (decoded.purpose !== "google_link" || !decoded.googleSub || !decoded.googleEmail) {
    throw new HttpError(401, "invalid_link_token", "Invalid Google link token.");
  }
  return decoded;
}

export async function issueExchangeCode(pool: Pool, patientId: string): Promise<string> {
  const code = crypto.randomBytes(32).toString("base64url");
  await pool.query(
    `INSERT INTO oauth_exchange_codes (code, patient_id, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '2 minutes')`,
    [code, patientId]
  );
  return code;
}

export async function createIsolatedGooglePatient(
  pool: Pool,
  identity: VerifiedGoogleIdentity
): Promise<string> {
  const patientId = crypto.randomUUID();
  const patientCode = `G-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const scopes = ["clinical_read", "clinical_write", "emergency_passport", "full_handoff"] as const;

  await withTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO users (id, email, patient_code, role, pin_hash, has_local_pin, google_sub, google_email, is_active)
       VALUES ($1, $2, $3, 'patient', NULL, FALSE, $4, $2, TRUE)`,
      [patientId, identity.email, patientCode, identity.sub]
    );

    await client.query(
      `INSERT INTO patient_profiles (id, full_name, preferred_language, dob, blood_group, emergency_contact)
       VALUES ($1, $2, 'en', '1990-01-01', 'Unknown', 'Not set')`,
      [patientId, identity.name]
    );

    for (const scope of scopes) {
      await client.query(
        `INSERT INTO patient_consents (id, patient_id, scope, granted_to_hospital, is_active)
         VALUES ($1, $2, $3, '*', TRUE)`,
        [crypto.randomUUID(), patientId, scope]
      );
    }
  });

  return patientId;
}
