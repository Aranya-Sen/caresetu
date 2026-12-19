import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import type { Pool } from "pg";
import { z } from "zod";
import { config } from "../config.js";
import { createRequireAuth, HttpError, signPatientToken } from "../middleware/auth.js";
import {
  createIsolatedGooglePatient,
  createOAuthTransaction,
  exchangeAndVerifyGoogleCode,
  isGoogleOAuthConfigured,
  issueExchangeCode,
  signGoogleLinkToken,
  verifyGoogleLinkToken,
  type GoogleCodeExchanger,
} from "../services/googleAuth.js";
import { recordAudit } from "../services/sync.js";

const loginSchema = z.object({
  patientCode: z.string().trim().min(1).max(128),
  pin: z.string().trim().min(4).max(72).optional(),
  password: z.string().trim().min(4).max(72).optional(),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(72),
  preferredLanguage: z.enum(["en", "bn"]).default("en"),
  acceptTerms: z.literal(true),
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "rate_limited",
    message: "Too many registration attempts. Please try again later.",
  },
});

function generatePatientCode(): string {
  return `CS-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

const exchangeSchema = z.object({
  exchange: z.string().trim().min(10),
});

const linkWithPinSchema = z.object({
  linkToken: z.string().trim().min(10),
  patientCode: z.string().trim().min(1).max(64),
  pin: z.string().trim().min(4).max(32),
});

export interface AuthRouterDeps {
  googleExchanger?: GoogleCodeExchanger;
}

export function createAuthRouter(pool: Pool, deps: AuthRouterDeps = {}): Router {
  const router = Router();
  const requireAuth = createRequireAuth(pool);
  const verifyGoogleCode = deps.googleExchanger ?? exchangeAndVerifyGoogleCode;

  router.get("/demo-patients", async (_req: Request, res: Response, next) => {
    try {
      const { rows } = await pool.query<{
        id: string;
        patient_code: string;
        full_name: string;
        preferred_language: "en" | "bn";
        blood_group: string;
      }>(
        `SELECT u.id, u.patient_code, p.full_name, p.preferred_language, p.blood_group
         FROM users u
         JOIN patient_profiles p ON p.id = u.id
         WHERE u.is_active = TRUE
           AND p.is_deleted = FALSE
           AND u.has_local_pin = TRUE
           AND u.patient_code LIKE 'DEMO-%'
         ORDER BY u.patient_code ASC`
      );

      res.json({
        patients: rows.map((r) => ({
          id: r.id,
          patientCode: r.patient_code,
          fullName: r.full_name,
          preferredLanguage: r.preferred_language,
          bloodGroup: r.blood_group,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/register", registerLimiter, async (req: Request, res: Response, next) => {
    const client = await pool.connect();
    try {
      const parsed = registerSchema.parse(req.body);
      const normalizedEmail = parsed.email.toLowerCase();
      const passwordHash = await bcrypt.hash(parsed.password, 10);

      await client.query("BEGIN");

      const existing = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(google_email) = $1 LIMIT 1`,
        [normalizedEmail]
      );
      if (existing.rows.length > 0) {
        await client.query("ROLLBACK");
        throw new HttpError(409, "email_exists", "An account with this email already exists.");
      }

      const patientId = crypto.randomUUID();
      let patientCode = "";
      let inserted = false;

      for (let attempt = 0; attempt < 3; attempt++) {
        patientCode = generatePatientCode();
        try {
          await client.query("SAVEPOINT sp_insert_user");
          await client.query(
            `INSERT INTO users (id, email, patient_code, role, pin_hash, has_local_pin, email_verified, is_active)
             VALUES ($1, $2, $3, 'patient', $4, TRUE, FALSE, TRUE)`,
            [patientId, normalizedEmail, patientCode, passwordHash]
          );
          await client.query("RELEASE SAVEPOINT sp_insert_user");
          inserted = true;
          break;
        } catch (insertErr) {
          await client.query("ROLLBACK TO SAVEPOINT sp_insert_user").catch(() => undefined);
          const pgErr = insertErr as { code?: string; constraint?: string };
          if (pgErr.code === "23505" && pgErr.constraint === "users_patient_code_key" && attempt < 2) {
            continue;
          }
          throw insertErr;
        }
      }

      if (!inserted) {
        await client.query("ROLLBACK");
        throw new HttpError(500, "patient_code_generation_failed", "Could not generate a unique patient code.");
      }

      await client.query(
        `INSERT INTO patient_profiles (id, full_name, preferred_language, dob, blood_group, emergency_contact, is_deleted)
         VALUES ($1, $2, $3, '1990-01-01', 'Unknown', 'Not provided', FALSE)`,
        [patientId, parsed.fullName, parsed.preferredLanguage]
      );

      const defaultScopes: Array<{ scope: string; active: boolean }> = [
        { scope: "clinical_read", active: true },
        { scope: "clinical_write", active: false },
        { scope: "emergency_passport", active: false },
        { scope: "full_handoff", active: false },
      ];
      for (const s of defaultScopes) {
        await client.query(
          `INSERT INTO patient_consents (id, patient_id, scope, granted_to_hospital, is_active)
           VALUES ($1, $2, $3, '*', $4)`,
          [crypto.randomUUID(), patientId, s.scope, s.active]
        );
      }

      await client.query("COMMIT");
      await recordAudit(pool, patientId, "patient", "patient_registered", {
        source: "email_password",
      });

      const token = signPatientToken(patientId, patientCode, "patient");
      res.status(201).json({
        token,
        patient: {
          id: patientId,
          patientCode,
          role: "patient",
          fullName: parsed.fullName,
          preferredLanguage: parsed.preferredLanguage,
          dob: "1990-01-01",
          bloodGroup: "Unknown",
          emergencyContact: "Not provided",
          hasLocalPin: true,
          googleLinked: false,
          googleEmail: null,
        },
      });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "23505"
      ) {
        const constraint = (err as { constraint?: string }).constraint ?? "";
        if (constraint.includes("email")) {
          next(new HttpError(409, "email_exists", "An account with this email already exists."));
          return;
        }
        next(new HttpError(409, "conflict", "A conflicting account record already exists."));
        return;
      }
      next(err);
    } finally {
      client.release();
    }
  });

  router.post("/login", async (req: Request, res: Response, next) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const secret = parsed.pin ?? parsed.password;
      if (!secret) {
        throw new HttpError(400, "missing_credentials", "Enter your PIN or password.");
      }
      const { rows } = await pool.query<{
        id: string;
        patient_code: string;
        role: "patient" | "clinician" | "admin";
        pin_hash: string | null;
        has_local_pin: boolean;
        google_sub: string | null;
        google_email: string | null;
        full_name: string;
        preferred_language: "en" | "bn";
        dob: string;
        blood_group: string;
        emergency_contact: string;
      }>(
        `SELECT u.id, u.patient_code, u.role, u.pin_hash, u.has_local_pin, u.google_sub, u.google_email,
                p.full_name, p.preferred_language, p.dob::text AS dob, p.blood_group, p.emergency_contact
         FROM users u
         JOIN patient_profiles p ON p.id = u.id
         WHERE (u.patient_code = $1 OR LOWER(u.email) = LOWER($1) OR LOWER(u.google_email) = LOWER($1))
           AND u.is_active = TRUE AND p.is_deleted = FALSE`,
        [parsed.patientCode]
      );

      const row = rows[0];
      if (!row || !row.pin_hash || !bcrypt.compareSync(secret, row.pin_hash)) {
        throw new HttpError(401, "invalid_credentials", "Invalid patient code/email or password.");
      }

      const token = signPatientToken(row.id, row.patient_code, row.role);
      res.json({
        token,
        patient: {
          id: row.id,
          patientCode: row.patient_code,
          role: row.role,
          fullName: row.full_name,
          preferredLanguage: row.preferred_language,
          dob: row.dob,
          bloodGroup: row.blood_group,
          emergencyContact: row.emergency_contact,
          hasLocalPin: row.has_local_pin,
          googleLinked: Boolean(row.google_sub),
          googleEmail: row.google_email,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/me", requireAuth, async (req: Request, res: Response, next) => {
    try {
      const { rows } = await pool.query<{
        id: string;
        patient_code: string;
        role: "patient" | "clinician" | "admin";
        has_local_pin: boolean;
        google_sub: string | null;
        google_email: string | null;
        full_name: string;
        preferred_language: "en" | "bn";
        dob: string;
        blood_group: string;
        emergency_contact: string;
      }>(
        `SELECT u.id, u.patient_code, u.role, u.has_local_pin, u.google_sub, u.google_email,
                p.full_name, p.preferred_language, p.dob::text AS dob, p.blood_group, p.emergency_contact
         FROM users u
         JOIN patient_profiles p ON p.id = u.id
         WHERE u.id = $1 AND p.is_deleted = FALSE`,
        [req.auth!.patientId]
      );

      const row = rows[0];
      if (!row) {
        throw new HttpError(404, "patient_not_found", "Patient profile not found.");
      }

      res.json({
        patient: {
          id: row.id,
          patientCode: row.patient_code,
          role: row.role,
          fullName: row.full_name,
          preferredLanguage: row.preferred_language,
          dob: row.dob,
          bloodGroup: row.blood_group,
          emergencyContact: row.emergency_contact,
          hasLocalPin: row.has_local_pin,
          googleLinked: Boolean(row.google_sub),
          googleEmail: row.google_email,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/google/status", (_req: Request, res: Response) => {
    res.json({ configured: isGoogleOAuthConfigured() });
  });

  router.get("/google/start", async (_req: Request, res: Response, next) => {
    try {
      if (!isGoogleOAuthConfigured() && !deps.googleExchanger) {
        throw new HttpError(
          503,
          "google_oauth_unconfigured",
          "Google OAuth credentials are not configured on this server."
        );
      }
      const { authUrl } = await createOAuthTransaction(pool, {
        mode: "login",
        redirectTo: "/dashboard",
      });
      res.redirect(authUrl);
    } catch (err) {
      next(err);
    }
  });

  router.post("/google/link/start", requireAuth, async (req: Request, res: Response, next) => {
    try {
      if (!isGoogleOAuthConfigured() && !deps.googleExchanger) {
        throw new HttpError(
          503,
          "google_oauth_unconfigured",
          "Google OAuth credentials are not configured on this server."
        );
      }
      const { authUrl } = await createOAuthTransaction(pool, {
        mode: "link",
        linkPatientId: req.auth!.patientId,
        redirectTo: "/privacy",
      });
      res.json({ authUrl });
    } catch (err) {
      next(err);
    }
  });

  router.get("/google/callback", async (req: Request, res: Response, next) => {
    try {
      const code = typeof req.query.code === "string" ? req.query.code.trim() : "";
      const state = typeof req.query.state === "string" ? req.query.state.trim() : "";
      const oauthError = typeof req.query.error === "string" ? req.query.error.trim() : "";

      if (oauthError) {
        res.redirect(`${config.corsOrigin}/auth/google/callback?error=${encodeURIComponent(oauthError)}`);
        return;
      }

      if (!code || !state) {
        throw new HttpError(400, "invalid_oauth_callback", "Missing authorization code or state.");
      }

      const txRes = await pool.query<{
        state: string;
        code_verifier: string;
        nonce: string;
        mode: "login" | "link";
        link_patient_id: string | null;
        redirect_to: string;
      }>(
        `DELETE FROM oauth_transactions
         WHERE state = $1 AND expires_at > NOW()
         RETURNING state, code_verifier, nonce, mode, link_patient_id, redirect_to`,
        [state]
      );

      const tx = txRes.rows[0];
      if (!tx) {
        throw new HttpError(400, "invalid_or_expired_state", "OAuth state is invalid or expired.");
      }

      const identity = await verifyGoogleCode({
        code,
        codeVerifier: tx.code_verifier,
        expectedNonce: tx.nonce,
      });

      if (tx.mode === "link" && tx.link_patient_id) {
        const dup = await pool.query<{ id: string }>(
          `SELECT id FROM users WHERE google_sub = $1 AND id != $2`,
          [identity.sub, tx.link_patient_id]
        );
        if ((dup.rowCount ?? 0) > 0) {
          throw new HttpError(
            409,
            "google_already_linked",
            "This Google account is already linked to another CareSetu profile."
          );
        }

        await pool.query(
          `UPDATE users SET google_sub = $1, google_email = $2 WHERE id = $3`,
          [identity.sub, identity.email, tx.link_patient_id]
        );
        await recordAudit(pool, tx.link_patient_id, `patient:${tx.link_patient_id}`, "GOOGLE_LINKED", {
          provider: "google",
        });

        res.redirect(`${config.corsOrigin}/auth/google/callback?linked=1`);
        return;
      }

      // Login flow: match strictly by verified google_sub
      const bySub = await pool.query<{ id: string }>(
        `SELECT u.id FROM users u
         JOIN patient_profiles p ON p.id = u.id
         WHERE u.google_sub = $1 AND u.is_active = TRUE AND p.is_deleted = FALSE`,
        [identity.sub]
      );

      if (bySub.rows[0]) {
        const exchange = await issueExchangeCode(pool, bySub.rows[0].id);
        res.redirect(`${config.corsOrigin}/auth/google/callback?exchange=${encodeURIComponent(exchange)}`);
        return;
      }

      // Prevent automatic email-based linking; require PIN verification
      const byEmail = await pool.query<{ id: string }>(
        `SELECT u.id FROM users u
         JOIN patient_profiles p ON p.id = u.id
         WHERE LOWER(u.email) = LOWER($1) AND u.is_active = TRUE AND p.is_deleted = FALSE`,
        [identity.email]
      );

      if (byEmail.rows[0]) {
        const linkToken = signGoogleLinkToken(identity.sub, identity.email);
        res.redirect(
          `${config.corsOrigin}/auth/google/callback?link_token=${encodeURIComponent(linkToken)}`
        );
        return;
      }

      const newPatientId = await createIsolatedGooglePatient(pool, identity);
      const exchange = await issueExchangeCode(pool, newPatientId);
      res.redirect(`${config.corsOrigin}/auth/google/callback?exchange=${encodeURIComponent(exchange)}`);
    } catch (err) {
      next(err);
    }
  });

  router.post("/google/exchange", async (req: Request, res: Response, next) => {
    try {
      const { exchange } = exchangeSchema.parse(req.body);
      const codeRes = await pool.query<{ patient_id: string }>(
        `UPDATE oauth_exchange_codes
         SET used = TRUE
         WHERE code = $1 AND used = FALSE AND expires_at > NOW()
         RETURNING patient_id`,
        [exchange]
      );

      const row = codeRes.rows[0];
      if (!row) {
        throw new HttpError(401, "invalid_exchange_code", "Exchange code is invalid, used, or expired.");
      }

      const userRes = await pool.query<{
        id: string;
        patient_code: string;
        role: "patient" | "clinician" | "admin";
        has_local_pin: boolean;
        google_sub: string | null;
        google_email: string | null;
        full_name: string;
        preferred_language: "en" | "bn";
        dob: string;
        blood_group: string;
        emergency_contact: string;
      }>(
        `SELECT u.id, u.patient_code, u.role, u.has_local_pin, u.google_sub, u.google_email,
                p.full_name, p.preferred_language, p.dob::text AS dob, p.blood_group, p.emergency_contact
         FROM users u
         JOIN patient_profiles p ON p.id = u.id
         WHERE u.id = $1 AND u.is_active = TRUE AND p.is_deleted = FALSE`,
        [row.patient_id]
      );

      const patient = userRes.rows[0];
      if (!patient) {
        throw new HttpError(404, "patient_not_found", "Patient account unavailable.");
      }

      const token = signPatientToken(patient.id, patient.patient_code, patient.role);
      res.json({
        token,
        patient: {
          id: patient.id,
          patientCode: patient.patient_code,
          role: patient.role,
          fullName: patient.full_name,
          preferredLanguage: patient.preferred_language,
          dob: patient.dob,
          bloodGroup: patient.blood_group,
          emergencyContact: patient.emergency_contact,
          hasLocalPin: patient.has_local_pin,
          googleLinked: Boolean(patient.google_sub),
          googleEmail: patient.google_email,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/google/link-pin", async (req: Request, res: Response, next) => {
    try {
      const parsed = linkWithPinSchema.parse(req.body);
      const linkClaim = verifyGoogleLinkToken(parsed.linkToken);

      const { rows } = await pool.query<{
        id: string;
        patient_code: string;
        role: "patient" | "clinician" | "admin";
        pin_hash: string | null;
        has_local_pin: boolean;
        full_name: string;
        preferred_language: "en" | "bn";
        dob: string;
        blood_group: string;
        emergency_contact: string;
      }>(
        `SELECT u.id, u.patient_code, u.role, u.pin_hash, u.has_local_pin,
                p.full_name, p.preferred_language, p.dob::text AS dob, p.blood_group, p.emergency_contact
         FROM users u
         JOIN patient_profiles p ON p.id = u.id
         WHERE u.patient_code = $1 AND u.is_active = TRUE AND p.is_deleted = FALSE`,
        [parsed.patientCode]
      );

      const user = rows[0];
      if (!user || !user.pin_hash || !bcrypt.compareSync(parsed.pin, user.pin_hash)) {
        throw new HttpError(401, "invalid_credentials", "Invalid patient code or PIN.");
      }

      const dup = await pool.query<{ id: string }>(
        `SELECT id FROM users WHERE google_sub = $1 AND id != $2`,
        [linkClaim.googleSub, user.id]
      );
      if ((dup.rowCount ?? 0) > 0) {
        throw new HttpError(
          409,
          "google_already_linked",
          "This Google account is already linked to another profile."
        );
      }

      await pool.query(
        `UPDATE users SET google_sub = $1, google_email = $2 WHERE id = $3`,
        [linkClaim.googleSub, linkClaim.googleEmail, user.id]
      );
      await recordAudit(pool, user.id, `patient:${user.id}`, "GOOGLE_LINKED_WITH_PIN", {
        provider: "google",
      });

      const token = signPatientToken(user.id, user.patient_code, user.role);
      res.json({
        token,
        patient: {
          id: user.id,
          patientCode: user.patient_code,
          role: user.role,
          fullName: user.full_name,
          preferredLanguage: user.preferred_language,
          dob: user.dob,
          bloodGroup: user.blood_group,
          emergencyContact: user.emergency_contact,
          hasLocalPin: user.has_local_pin,
          googleLinked: true,
          googleEmail: linkClaim.googleEmail,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/google/link", requireAuth, async (req: Request, res: Response, next) => {
    try {
      const patientId = req.auth!.patientId;
      const { rows } = await pool.query<{ has_local_pin: boolean; pin_hash: string | null }>(
        `SELECT has_local_pin, pin_hash FROM users WHERE id = $1`,
        [patientId]
      );
      const user = rows[0];
      if (!user || !user.has_local_pin || !user.pin_hash) {
        throw new HttpError(
          400,
          "unlink_requires_alternative_login",
          "Cannot unlink Google because no local patient PIN is configured for this account."
        );
      }

      await pool.query(
        `UPDATE users SET google_sub = NULL, google_email = NULL WHERE id = $1`,
        [patientId]
      );
      await recordAudit(pool, patientId, `patient:${patientId}`, "GOOGLE_UNLINKED", {
        provider: "google",
      });

      res.json({ unlinked: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
