import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { withTransaction } from "../db/postgres.js";
import { createRequireAuth, requirePatientOwnership } from "../middleware/auth.js";
import { context, forget, listMemories } from "../services/memory.js";
import { cancelPendingSyncOps, recordAudit } from "../services/sync.js";

const updateConsentSchema = z.object({
  scope: z.enum(["clinical_read", "clinical_write", "emergency_passport", "full_handoff"]),
  isActive: z.boolean(),
});

export function createPrivacyRouter(pool: Pool): Router {
  const router = Router();
  const requireAuth = createRequireAuth(pool);

  router.get(
    "/:id/consent",
    requireAuth,
    requirePatientOwnership,
    async (req: Request, res: Response, next) => {
      try {
        const { rows } = await pool.query(
          `SELECT id, scope, granted_to_hospital AS "grantedToHospital", is_active AS "isActive",
                  granted_at AS "grantedAt", revoked_at AS "revokedAt"
           FROM patient_consents WHERE patient_id = $1 ORDER BY scope ASC`,
          [req.auth!.patientId]
        );
        res.json({ consents: rows });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    "/:id/consent",
    requireAuth,
    requirePatientOwnership,
    async (req: Request, res: Response, next) => {
      try {
        const patientId = req.auth!.patientId;
        const input = updateConsentSchema.parse(req.body);

        await pool.query(
          `UPDATE patient_consents
           SET is_active = $1,
               revoked_at = CASE WHEN $1 = FALSE THEN NOW() ELSE NULL END
           WHERE patient_id = $2 AND scope = $3`,
          [input.isActive, patientId, input.scope]
        );

        await recordAudit(pool, patientId, `patient:${patientId}`, "CONSENT_UPDATED", {
          scope: input.scope,
          isActive: input.isActive,
        });

        const { rows } = await pool.query(
          `SELECT id, scope, is_active AS "isActive", granted_at AS "grantedAt", revoked_at AS "revokedAt"
           FROM patient_consents WHERE patient_id = $1 ORDER BY scope ASC`,
          [patientId]
        );

        res.json({ consents: rows });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    "/:id/memory",
    requireAuth,
    requirePatientOwnership,
    async (req: Request, res: Response, next) => {
      try {
        res.setHeader("Cache-Control", "no-store");
        const patientId = req.auth!.patientId;
        const question =
          typeof req.query.q === "string" && req.query.q.trim().length > 0
            ? req.query.q.trim()
            : "Summarize all hospital visits, allergies, medications, and lab tests.";

        let geniffyContext: {
          available: boolean;
          notes: string;
          isEmpty: boolean;
          trustLevel: "untrusted_factual_notes";
          error: string | null;
        } = {
          available: true,
          notes: "",
          isEmpty: true,
          trustLevel: "untrusted_factual_notes",
          error: null,
        };

        let learnedMemories: Array<{
          id: number;
          text: string;
          status: string;
          learnedAt: string | null;
        }> = [];

        try {
          const ctx = await context(patientId, question, { withSources: true });
          geniffyContext = {
            available: true,
            notes: ctx.notes,
            isEmpty: ctx.isEmpty,
            trustLevel: ctx.trustLevel,
            error: null,
          };
          learnedMemories = await listMemories(patientId, 50);
        } catch (err) {
          geniffyContext = {
            available: false,
            notes: "",
            isEmpty: true,
            trustLevel: "untrusted_factual_notes",
            error: err instanceof Error ? err.message : "Geniffy memory inspection unavailable",
          };
        }

        const [syncOpsRes, auditLogsRes] = await Promise.all([
          pool.query(
            `SELECT id, op_type AS "opType", target_id AS "targetId", status, attempts,
                    last_error AS "lastError", source_id AS "sourceId", updated_at AS "updatedAt"
             FROM geniffy_sync_status WHERE patient_id = $1 ORDER BY updated_at DESC LIMIT 25`,
            [patientId]
          ),
          pool.query(
            `SELECT id, actor, action, details_json AS "detailsJson", created_at AS "createdAt"
             FROM audit_events WHERE patient_id = $1 ORDER BY created_at DESC LIMIT 30`,
            [patientId]
          ),
        ]);

        res.json({
          patientId,
          geniffySpace: `user_${patientId}`,
          geniffyContext,
          learnedMemories,
          syncOps: syncOpsRes.rows,
          auditLogs: auditLogsRes.rows,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete(
    "/:id/memory",
    requireAuth,
    requirePatientOwnership,
    async (req: Request, res: Response, next) => {
      try {
        const patientId = req.auth!.patientId;

        const cancelledSyncOps = await cancelPendingSyncOps(pool, patientId);

        await pool.query(
          `UPDATE doctor_access_grants SET revoked = TRUE, revoked_at = NOW() WHERE patient_id = $1`,
          [patientId]
        );

        let geniffyDeleted = false;
        let geniffyError: string | null = null;
        try {
          await forget(patientId);
          geniffyDeleted = true;
        } catch (err) {
          geniffyError =
            err instanceof Error ? err.message : "Failed to delete Geniffy memory space.";
        }

        if (!geniffyDeleted) {
          await recordAudit(pool, patientId, `patient:${patientId}`, "MEMORY_DELETE_PARTIAL", {
            cancelledSyncOps,
            geniffyDeleted: false,
            error: geniffyError,
          });

          res.status(502).json({
            deleted: false,
            partialDeletion: true,
            geniffyDeleted: false,
            localRecordsDeleted: false,
            cancelledSyncOps,
            error: geniffyError,
            message:
              "Pending sync operations were cancelled and sharing tokens revoked, but Geniffy memory deletion failed. Local clinical records were preserved.",
          });
          return;
        }

        await withTransaction(pool, async (client) => {
          await client.query(`DELETE FROM medical_tests WHERE patient_id = $1`, [patientId]);
          await client.query(`DELETE FROM allergies WHERE patient_id = $1`, [patientId]);
          await client.query(`DELETE FROM medication_changes WHERE patient_id = $1`, [patientId]);
          await client.query(`DELETE FROM medications WHERE patient_id = $1`, [patientId]);
          await client.query(`DELETE FROM diagnoses WHERE patient_id = $1`, [patientId]);
          await client.query(`DELETE FROM hospital_visits WHERE patient_id = $1`, [patientId]);
          await client.query(`DELETE FROM doctor_access_grants WHERE patient_id = $1`, [patientId]);
          await recordAudit(client, patientId, `patient:${patientId}`, "MEMORY_DELETED", {
            cancelledSyncOps,
            geniffyDeleted: true,
            localRecordsDeleted: true,
          });
        });

        res.json({
          deleted: true,
          partialDeletion: false,
          geniffyDeleted: true,
          localRecordsDeleted: true,
          cancelledSyncOps,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
