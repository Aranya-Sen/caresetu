import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import {
  createRequireAuth,
  hasActiveConsent,
  HttpError,
  requirePatientOwnership,
} from "../middleware/auth.js";
import { SAFETY_DISCLAIMER } from "../services/safetyShield.js";
import { recordAudit } from "../services/sync.js";

const createPassportSchema = z.object({
  mode: z.enum(["emergency", "handoff"]).default("handoff"),
  expiresInMinutes: z.number().int().min(5).max(1440).default(60),
});

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function createPassportRouter(pool: Pool): Router {
  const router = Router();
  const requireAuth = createRequireAuth(pool);

  router.get(
    "/patients/:id/passport",
    requireAuth,
    requirePatientOwnership,
    async (req: Request, res: Response, next) => {
      try {
        res.setHeader("Cache-Control", "no-store");
        const { rows } = await pool.query(
          `SELECT id, mode, expires_at AS "expiresAt", revoked, revoked_at AS "revokedAt", created_at AS "createdAt"
           FROM doctor_access_grants
           WHERE patient_id = $1
           ORDER BY created_at DESC`,
          [req.auth!.patientId]
        );
        res.json({ tokens: rows });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/patients/:id/passport",
    requireAuth,
    requirePatientOwnership,
    async (req: Request, res: Response, next) => {
      try {
        res.setHeader("Cache-Control", "no-store");
        const patientId = req.auth!.patientId;
        const input = createPassportSchema.parse(req.body);
        const requiredScope =
          input.mode === "emergency" ? "emergency_passport" : "full_handoff";

        if (!(await hasActiveConsent(pool, patientId, requiredScope))) {
          throw new HttpError(
            403,
            "consent_required",
            `Consent for '${requiredScope}' is revoked.`
          );
        }

        const rawToken = crypto.randomBytes(32).toString("base64url");
        const tokenHash = hashToken(rawToken);
        const tokenId = crypto.randomUUID();
        const expiresAt = new Date(
          Date.now() + input.expiresInMinutes * 60 * 1000
        ).toISOString();

        await pool.query(
          `INSERT INTO doctor_access_grants (id, patient_id, token_hash, mode, expires_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [tokenId, patientId, tokenHash, input.mode, expiresAt]
        );

        await recordAudit(pool, patientId, `patient:${patientId}`, "PASSPORT_ISSUED", {
          tokenId,
          mode: input.mode,
          expiresAt,
        });

        res.status(201).json({
          tokenId,
          token: rawToken,
          mode: input.mode,
          expiresAt,
          qrPayload: rawToken,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete(
    "/patients/:id/passport/:tokenId",
    requireAuth,
    requirePatientOwnership,
    async (req: Request, res: Response, next) => {
      try {
        res.setHeader("Cache-Control", "no-store");
        const patientId = req.auth!.patientId;
        const tokenId = String(req.params.tokenId);

        const result = await pool.query(
          `UPDATE doctor_access_grants
           SET revoked = TRUE, revoked_at = NOW()
           WHERE id = $1 AND patient_id = $2`,
          [tokenId, patientId]
        );

        if ((result.rowCount ?? 0) === 0) {
          throw new HttpError(404, "passport_not_found", "Passport token not found.");
        }

        await recordAudit(pool, patientId, `patient:${patientId}`, "PASSPORT_REVOKED", {
          tokenId,
        });

        res.json({ revoked: true, tokenId });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get("/passport/:token", async (req: Request, res: Response, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");

      const rawToken = typeof req.params.token === "string" ? req.params.token.trim() : "";
      if (!rawToken) {
        throw new HttpError(400, "invalid_token", "Missing passport token.");
      }

      const tokenHash = hashToken(rawToken);
      const { rows } = await pool.query<{
        id: string;
        patient_id: string;
        mode: "emergency" | "handoff";
        expires_at: string;
        revoked: boolean;
      }>(
        `SELECT id, patient_id, mode, expires_at::text AS expires_at, revoked
         FROM doctor_access_grants WHERE token_hash = $1`,
        [tokenHash]
      );

      const tokenRow = rows[0];
      if (!tokenRow) {
        throw new HttpError(404, "passport_invalid", "Care Passport token is invalid.");
      }
      if (tokenRow.revoked) {
        throw new HttpError(403, "passport_revoked", "Care Passport token has been revoked.");
      }
      if (Date.parse(tokenRow.expires_at) <= Date.now()) {
        throw new HttpError(403, "passport_expired", "Care Passport token has expired.");
      }

      const requiredScope =
        tokenRow.mode === "emergency" ? "emergency_passport" : "full_handoff";
      if (!(await hasActiveConsent(pool, tokenRow.patient_id, requiredScope))) {
        throw new HttpError(
          403,
          "consent_revoked",
          "Patient has revoked sharing consent for this passport."
        );
      }

      const patientRes = await pool.query<{
        fullName: string;
        bloodGroup: string;
        emergencyContact: string;
      }>(
        `SELECT full_name AS "fullName", blood_group AS "bloodGroup", emergency_contact AS "emergencyContact"
         FROM patient_profiles WHERE id = $1 AND is_deleted = FALSE`,
        [tokenRow.patient_id]
      );
      const patient = patientRes.rows[0];
      if (!patient) {
        throw new HttpError(404, "patient_not_found", "Patient record is unavailable.");
      }

      const [allergiesRes, medsRes] = await Promise.all([
        pool.query(
          `SELECT allergen, severity, reaction, reported_hospital AS "reportedHospital", reported_date::text AS "reportedDate"
           FROM allergies WHERE patient_id = $1 ORDER BY reported_date DESC`,
          [tokenRow.patient_id]
        ),
        pool.query(
          `SELECT drug_name AS "drugName", dosage, frequency, status, prescribed_date::text AS "prescribedDate"
           FROM medications WHERE patient_id = $1 AND status != 'discontinued'
           ORDER BY prescribed_date DESC`,
          [tokenRow.patient_id]
        ),
      ]);

      const visits =
        tokenRow.mode === "handoff"
          ? (
              await pool.query(
                `SELECT v.hospital_name AS "hospitalName", v.department, v.visit_date::text AS "visitDate",
                        COALESCE(d.diagnosis_text, '') AS diagnosis
                 FROM hospital_visits v
                 LEFT JOIN LATERAL (
                   SELECT diagnosis_text FROM diagnoses WHERE visit_id = v.id ORDER BY is_primary DESC LIMIT 1
                 ) d ON TRUE
                 WHERE v.patient_id = $1 ORDER BY v.visit_date DESC LIMIT 10`,
                [tokenRow.patient_id]
              )
            ).rows
          : [];

      const labTests =
        tokenRow.mode === "handoff"
          ? (
              await pool.query(
                `SELECT test_name AS "testName", result_summary AS "resultSummary",
                        test_date::text AS "testDate", hospital_name AS "hospitalName"
                 FROM medical_tests WHERE patient_id = $1 ORDER BY test_date DESC LIMIT 10`,
                [tokenRow.patient_id]
              )
            ).rows
          : [];

      await recordAudit(pool, tokenRow.patient_id, "clinician:passport_qr", "PASSPORT_ACCESSED", {
        tokenId: tokenRow.id,
        mode: tokenRow.mode,
      });

      res.json({
        mode: tokenRow.mode,
        expiresAt: tokenRow.expires_at,
        patient,
        allergies: allergiesRes.rows,
        activeMedications: medsRes.rows,
        visits,
        labTests,
        disclaimer: SAFETY_DISCLAIMER,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
