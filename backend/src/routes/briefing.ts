import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { config } from "../config.js";
import {
  createRequireAuth,
  createRequireConsent,
  requirePatientOwnership,
} from "../middleware/auth.js";
import { recall } from "../services/memory.js";
import {
  checkAllergyClashes,
  checkDuplicateTests,
  detectContradictions,
  SAFETY_DISCLAIMER,
  type AllergyRecord,
  type LabTestRecord,
  type MedicationRecord,
} from "../services/safetyShield.js";
import { recordAudit } from "../services/sync.js";

const safetyCheckSchema = z.object({
  proposedMedications: z.array(z.string().trim().min(1)).default([]),
  proposedTests: z.array(z.string().trim().min(1)).default([]),
  referenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  windowDays: z.number().int().min(1).max(365).default(config.duplicateTestWindowDays),
});

export function createBriefingRouter(pool: Pool): Router {
  const router = Router();
  const requireAuth = createRequireAuth(pool);
  const requireReadConsent = createRequireConsent(pool, "clinical_read");

  router.get(
    "/:id/briefing",
    requireAuth,
    requirePatientOwnership,
    requireReadConsent,
    async (req: Request, res: Response, next) => {
      try {
        const patientId = req.auth!.patientId;
        const reason =
          typeof req.query.reason === "string" && req.query.reason.trim().length > 0
            ? req.query.reason.trim()
            : "Cross-hospital clinical handoff: allergies, active medications, recent tests, diagnoses";

        const [allergiesRes, medsRes, labsRes, visitsRes] = await Promise.all([
          pool.query<AllergyRecord>(
            `SELECT id, allergen, normalized_allergen AS "normalizedAllergen", drug_class AS "drugClass",
                    severity, reaction, reported_hospital AS "reportedHospital", reported_date::text AS "reportedDate"
             FROM allergies WHERE patient_id = $1 ORDER BY reported_date DESC`,
            [patientId]
          ),
          pool.query<MedicationRecord>(
            `SELECT m.id, m.drug_name AS "drugName", m.normalized_drug AS "normalizedDrug",
                    m.dosage, m.status, m.prescribed_date::text AS "prescribedDate",
                    v.hospital_name AS "hospitalName"
             FROM medications m
             JOIN hospital_visits v ON v.id = m.visit_id
             WHERE m.patient_id = $1
             ORDER BY m.prescribed_date DESC`,
            [patientId]
          ),
          pool.query<LabTestRecord>(
            `SELECT id, test_name AS "testName", normalized_test AS "normalizedTest",
                    result_summary AS "resultSummary", test_date::text AS "testDate", hospital_name AS "hospitalName"
             FROM medical_tests WHERE patient_id = $1 ORDER BY test_date DESC LIMIT 15`,
            [patientId]
          ),
          pool.query<{
            id: string;
            hospitalName: string;
            department: string;
            visitDate: string;
            diagnosis: string;
            geniffySourceId: string | null;
            geniffySyncStatus: string;
          }>(
            `SELECT v.id, v.hospital_name AS "hospitalName", v.department,
                    v.visit_date::text AS "visitDate",
                    COALESCE(d.diagnosis_text, '') AS diagnosis,
                    v.geniffy_source_id AS "geniffySourceId",
                    v.geniffy_sync_status AS "geniffySyncStatus"
             FROM hospital_visits v
             LEFT JOIN LATERAL (
               SELECT diagnosis_text FROM diagnoses WHERE visit_id = v.id ORDER BY is_primary DESC LIMIT 1
             ) d ON TRUE
             WHERE v.patient_id = $1
             ORDER BY v.visit_date DESC LIMIT 10`,
            [patientId]
          ),
        ]);

        const allergies = allergiesRes.rows;
        const medications = medsRes.rows;
        const labTests = labsRes.rows;
        const visits = visitsRes.rows;

        let geniffyNotes = "";
        let geniffyAvailable = true;
        let geniffyError: string | null = null;
        let isEmpty = true;
        const routeStartMs = Date.now();
        let geniffyRecallMs = 0;

        try {
          const recallStartMs = Date.now();
          const recalled = await recall(patientId, reason);
          geniffyRecallMs = Date.now() - recallStartMs;
          geniffyNotes = recalled.notes;
          isEmpty = recalled.isEmpty;
        } catch (err) {
          geniffyAvailable = false;
          geniffyError =
            err instanceof Error ? err.message : "Geniffy briefing unavailable";
        }

        const contradictions = detectContradictions(medications, allergies);
        const activeMedications = medications.filter((m) => m.status !== "discontinued");

        await recordAudit(pool, patientId, `patient:${patientId}`, "BRIEFING_GENERATED", {
          reason,
          geniffyAvailable,
          geniffyRecallMs,
        });

        res.json({
          cue: reason,
          timing: {
            geniffyRecallMs,
            totalBriefingMs: Date.now() - routeStartMs,
          },
          thirtySecondSummary: {
            allergiesCount: allergies.length,
            activeMedicationsCount: activeMedications.length,
            recentTestsCount: labTests.length,
            visitsCount: visits.length,
            headline:
              visits.length === 0 && isEmpty
                ? "No prior hospital visits or Geniffy memories recorded yet."
                : `${allergies.length} documented allergy(ies), ${activeMedications.length} active/changed medication(s), ${labTests.length} recent test(s) across ${new Set(visits.map((v) => v.hospitalName)).size} hospital(s).`,
          },
          confirmedStructuredRecords: {
            allergies,
            activeMedications,
            recentLabTests: labTests,
            recentVisits: visits,
          },
          recalledGeniffyNotes: {
            available: geniffyAvailable,
            isEmpty,
            notes: geniffyNotes,
            trustLevel: "untrusted_factual_notes",
            error: geniffyError,
          },
          contradictions,
          disclaimer: SAFETY_DISCLAIMER,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/:id/safety-check",
    requireAuth,
    requirePatientOwnership,
    requireReadConsent,
    async (req: Request, res: Response, next) => {
      try {
        const patientId = req.auth!.patientId;
        const input = safetyCheckSchema.parse(req.body);
        const refDate = input.referenceDate ?? new Date().toISOString().slice(0, 10);

        const [allergiesRes, medsRes, labsRes] = await Promise.all([
          pool.query<AllergyRecord>(
            `SELECT id, allergen, normalized_allergen AS "normalizedAllergen", drug_class AS "drugClass",
                    severity, reaction, reported_hospital AS "reportedHospital", reported_date::text AS "reportedDate"
             FROM allergies WHERE patient_id = $1`,
            [patientId]
          ),
          pool.query<MedicationRecord>(
            `SELECT m.id, m.drug_name AS "drugName", m.normalized_drug AS "normalizedDrug",
                    m.dosage, m.status, m.prescribed_date::text AS "prescribedDate",
                    v.hospital_name AS "hospitalName"
             FROM medications m
             JOIN hospital_visits v ON v.id = m.visit_id
             WHERE m.patient_id = $1`,
            [patientId]
          ),
          pool.query<LabTestRecord>(
            `SELECT id, test_name AS "testName", normalized_test AS "normalizedTest",
                    result_summary AS "resultSummary", test_date::text AS "testDate", hospital_name AS "hospitalName"
             FROM medical_tests WHERE patient_id = $1`,
            [patientId]
          ),
        ]);

        const allergyClashAlerts = checkAllergyClashes(
          input.proposedMedications,
          allergiesRes.rows
        );
        const duplicateTestAlerts = checkDuplicateTests(
          input.proposedTests,
          labsRes.rows,
          refDate,
          input.windowDays
        );
        const contradictions = detectContradictions(medsRes.rows, allergiesRes.rows);

        res.json({
          referenceDate: refDate,
          allergyClashAlerts,
          duplicateTestAlerts,
          contradictions,
          disclaimer: SAFETY_DISCLAIMER,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
