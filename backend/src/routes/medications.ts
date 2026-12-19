import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { withTransaction } from "../db/postgres.js";
import {
  createRequireAuth,
  createRequireConsent,
  HttpError,
  requirePatientOwnership,
} from "../middleware/auth.js";
import { correctMemory, findMemoryId } from "../services/memory.js";
import { recordAudit } from "../services/sync.js";

const updateMedicationSchema = z.object({
  status: z.enum(["active", "changed", "discontinued"]).optional(),
  dosage: z.string().trim().min(1).max(80).optional(),
  frequency: z.string().trim().min(1).max(80).optional(),
  correctionNote: z.string().trim().min(2).max(300),
});

interface MedRow {
  id: string;
  patient_id: string;
  visit_id: string;
  drug_name: string;
  dosage: string;
  frequency: string;
  status: "active" | "changed" | "discontinued";
  geniffy_memory_id: number | null;
}

export function createMedicationsRouter(pool: Pool): Router {
  const router = Router();
  const requireAuth = createRequireAuth(pool);
  const requireReadConsent = createRequireConsent(pool, "clinical_read");
  const requireWriteConsent = createRequireConsent(pool, "clinical_write");

  router.get(
    "/:id/medications",
    requireAuth,
    requirePatientOwnership,
    requireReadConsent,
    async (req: Request, res: Response, next) => {
      try {
        const patientId = req.auth!.patientId;
        const { rows } = await pool.query(
          `SELECT m.*, v.hospital_name
           FROM medications m
           JOIN hospital_visits v ON v.id = m.visit_id
           WHERE m.patient_id = $1
           ORDER BY m.prescribed_date DESC, m.updated_at DESC`,
          [patientId]
        );
        res.json({ medications: rows });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    "/:id/medications/:medId",
    requireAuth,
    requirePatientOwnership,
    requireWriteConsent,
    async (req: Request, res: Response, next) => {
      try {
        const patientId = req.auth!.patientId;
        const medId = String(req.params.medId);
        const input = updateMedicationSchema.parse(req.body);

        const existingRes = await pool.query<MedRow>(
          `SELECT * FROM medications WHERE id = $1 AND patient_id = $2`,
          [medId, patientId]
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw new HttpError(404, "medication_not_found", "Medication record not found.");
        }

        const patientRes = await pool.query<{ full_name: string }>(
          `SELECT full_name FROM patient_profiles WHERE id = $1 AND is_deleted = FALSE`,
          [patientId]
        );
        const patient = patientRes.rows[0];
        if (!patient) {
          throw new HttpError(404, "patient_not_found", "Patient not found.");
        }

        const nextStatus = input.status ?? existing.status;
        const nextDosage = input.dosage ?? existing.dosage;
        const nextFrequency = input.frequency ?? existing.frequency;
        const endedDate =
          nextStatus === "discontinued" ? new Date().toISOString().slice(0, 10) : null;

        await withTransaction(pool, async (client) => {
          await client.query(
            `UPDATE medications
             SET status = $1,
                 dosage = $2,
                 frequency = $3,
                 ended_date = $4,
                 geniffy_sync_status = 'pending',
                 updated_at = NOW()
             WHERE id = $5 AND patient_id = $6`,
            [nextStatus, nextDosage, nextFrequency, endedDate, medId, patientId]
          );

          await client.query(
            `INSERT INTO medication_changes (
               id, medication_id, patient_id, previous_dosage, new_dosage, previous_status, new_status, correction_note, geniffy_memory_id
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              crypto.randomUUID(),
              medId,
              patientId,
              existing.dosage,
              nextDosage,
              existing.status,
              nextStatus,
              input.correctionNote,
              existing.geniffy_memory_id,
            ]
          );
        });

        const correctedFact =
          nextStatus === "discontinued"
            ? `${patient.full_name} discontinued ${existing.drug_name} (previously ${existing.dosage}): ${input.correctionNote}.`
            : `${patient.full_name} takes ${existing.drug_name} ${nextDosage} (${nextFrequency}, status: ${nextStatus}): ${input.correctionNote}.`;

        let syncStatus: "synced" | "failed" = "failed";
        let resolvedMemoryId: number | null = existing.geniffy_memory_id;
        let syncError: string | null = null;

        try {
          if (!resolvedMemoryId) {
            const found = await findMemoryId(patientId, existing.drug_name);
            resolvedMemoryId = found?.id ?? null;
          }

          if (resolvedMemoryId !== null) {
            const corrected = await correctMemory(patientId, resolvedMemoryId, correctedFact);
            if (corrected.corrected) {
              syncStatus = "synced";
              await pool.query(
                `UPDATE medications SET geniffy_memory_id = $1, geniffy_sync_status = 'synced' WHERE id = $2`,
                [resolvedMemoryId, medId]
              );
            }
          } else {
            syncError =
              "No existing Geniffy memory ID found for this medication; local record updated without guessing an ID.";
          }
        } catch (err) {
          syncError =
            err instanceof Error ? err.message : "Geniffy medication correction failed.";
        }

        if (syncStatus === "failed") {
          await pool.query(
            `UPDATE medications SET geniffy_sync_status = 'failed' WHERE id = $1`,
            [medId]
          );
        }

        await recordAudit(pool, patientId, `patient:${patientId}`, "MED_CORRECTED", {
          medId,
          drugName: existing.drug_name,
          previousDosage: existing.dosage,
          newDosage: nextDosage,
          status: nextStatus,
          geniffySyncStatus: syncStatus,
          geniffyMemoryId: resolvedMemoryId,
        });

        const updatedRes = await pool.query(`SELECT * FROM medications WHERE id = $1`, [medId]);

        res.json({
          medication: updatedRes.rows[0],
          geniffySync: {
            status: syncStatus,
            memoryId: resolvedMemoryId,
            error: syncError,
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
