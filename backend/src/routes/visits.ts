import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { config } from "../config.js";
import { withTransaction } from "../db/postgres.js";
import {
  createRequireAuth,
  createRequireConsent,
  HttpError,
  requirePatientOwnership,
} from "../middleware/auth.js";
import {
  checkAllergyClashes,
  checkDuplicateTests,
  getDrugClass,
  normalizeDrugName,
  normalizeTestName,
  type AllergyRecord,
  type LabTestRecord,
} from "../services/safetyShield.js";
import { recordAudit, syncVisitToGeniffy } from "../services/sync.js";

const medicationInputSchema = z.object({
  drugName: z.string().trim().min(1).max(120),
  dosage: z.string().trim().min(1).max(80),
  frequency: z.string().trim().min(1).max(80).default("once daily"),
});

const allergyInputSchema = z.object({
  allergen: z.string().trim().min(1).max(120),
  severity: z.enum(["mild", "moderate", "severe"]).default("moderate"),
  reaction: z.string().trim().min(1).max(200),
});

const labTestInputSchema = z.object({
  testName: z.string().trim().min(1).max(120),
  resultSummary: z.string().trim().max(200).default("Pending / recorded"),
  testDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const createVisitSchema = z.object({
  hospitalName: z.string().trim().min(2).max(150),
  department: z.string().trim().min(2).max(100),
  doctorName: z.string().trim().max(120).default(""),
  visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format"),
  diagnosis: z.string().trim().min(2).max(300),
  clinicalNotes: z.string().trim().max(2000).default(""),
  medications: z.array(medicationInputSchema).default([]),
  allergies: z.array(allergyInputSchema).default([]),
  labTests: z.array(labTestInputSchema).default([]),
});

function buildClinicalMemoryNote(
  patientName: string,
  input: z.infer<typeof createVisitSchema>
): string {
  const parts: string[] = [
    `${patientName} visited ${input.hospitalName} (${input.department}) on ${input.visitDate} for ${input.diagnosis}.`,
  ];

  if (input.medications.length > 0) {
    const medText = input.medications
      .map((m) => `${m.drugName} ${m.dosage} (${m.frequency})`)
      .join(", ");
    parts.push(`${patientName} was prescribed ${medText} at ${input.hospitalName} on ${input.visitDate}.`);
  }

  for (const a of input.allergies) {
    parts.push(
      `${patientName} has a reported ${a.severity} ${a.allergen} allergy (${a.reaction}) recorded at ${input.hospitalName} on ${input.visitDate}.`
    );
  }

  for (const t of input.labTests) {
    const tDate = t.testDate ?? input.visitDate;
    parts.push(
      `${patientName} completed a ${t.testName} test (${t.resultSummary}) at ${input.hospitalName} on ${tDate}.`
    );
  }

  if (input.clinicalNotes) {
    parts.push(`Clinical note (${input.hospitalName}, ${input.visitDate}): ${input.clinicalNotes}`);
  }

  return parts.join(" ");
}

export function createVisitsRouter(pool: Pool): Router {
  const router = Router();
  const requireAuth = createRequireAuth(pool);
  const requireReadConsent = createRequireConsent(pool, "clinical_read");
  const requireWriteConsent = createRequireConsent(pool, "clinical_write");

  router.get(
    "/:id/visits",
    requireAuth,
    requirePatientOwnership,
    requireReadConsent,
    async (req: Request, res: Response, next) => {
      try {
        const patientId = req.auth!.patientId;
        const { rows: visits } = await pool.query<{
          id: string;
          hospital_name: string;
          department: string;
          doctor_name: string;
          visit_date: string;
          clinical_notes: string;
          geniffy_source_id: string | null;
          geniffy_sync_status: string;
          created_at: string;
        }>(
          `SELECT id, hospital_name, department, doctor_name, visit_date::text AS visit_date,
                  clinical_notes, geniffy_source_id, geniffy_sync_status, created_at
           FROM hospital_visits
           WHERE patient_id = $1
           ORDER BY visit_date DESC, created_at DESC`,
          [patientId]
        );

        const enriched = await Promise.all(
          visits.map(async (v) => {
            const [diags, meds, allergies, labs] = await Promise.all([
              pool.query(`SELECT id, diagnosis_text, icd_code, is_primary FROM diagnoses WHERE visit_id = $1`, [v.id]),
              pool.query(`SELECT * FROM medications WHERE visit_id = $1`, [v.id]),
              pool.query(`SELECT * FROM allergies WHERE visit_id = $1`, [v.id]),
              pool.query(`SELECT * FROM medical_tests WHERE visit_id = $1`, [v.id]),
            ]);

            return {
              id: v.id,
              hospitalName: v.hospital_name,
              department: v.department,
              doctorName: v.doctor_name,
              visitDate: v.visit_date,
              diagnosis: diags.rows[0]?.diagnosis_text ?? "",
              diagnoses: diags.rows,
              clinicalNotes: v.clinical_notes,
              geniffySourceId: v.geniffy_source_id,
              geniffySyncStatus: v.geniffy_sync_status,
              createdAt: v.created_at,
              medications: meds.rows,
              allergies: allergies.rows,
              labTests: labs.rows,
            };
          })
        );

        res.json({ visits: enriched });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/:id/visits",
    requireAuth,
    requirePatientOwnership,
    requireWriteConsent,
    async (req: Request, res: Response, next) => {
      try {
        const patientId = req.auth!.patientId;
        const input = createVisitSchema.parse(req.body);

        const patientRes = await pool.query<{ full_name: string }>(
          `SELECT full_name FROM patient_profiles WHERE id = $1 AND is_deleted = FALSE`,
          [patientId]
        );
        const patient = patientRes.rows[0];
        if (!patient) {
          throw new HttpError(404, "patient_not_found", "Patient not found.");
        }

        const [existingAllergiesRes, existingLabsRes] = await Promise.all([
          pool.query<AllergyRecord>(
            `SELECT id, allergen, normalized_allergen AS "normalizedAllergen", drug_class AS "drugClass",
                    severity, reaction, reported_hospital AS "reportedHospital", reported_date::text AS "reportedDate"
             FROM allergies WHERE patient_id = $1`,
            [patientId]
          ),
          pool.query<LabTestRecord>(
            `SELECT id, test_name AS "testName", normalized_test AS "normalizedTest",
                    result_summary AS "resultSummary", test_date::text AS "testDate", hospital_name AS "hospitalName"
             FROM medical_tests WHERE patient_id = $1`,
            [patientId]
          ),
        ]);

        const allergyClashes = checkAllergyClashes(
          input.medications.map((m) => m.drugName),
          existingAllergiesRes.rows
        );
        const duplicateTests = checkDuplicateTests(
          input.labTests.map((t) => t.testName),
          existingLabsRes.rows,
          input.visitDate,
          config.duplicateTestWindowDays
        );

        const visitId = crypto.randomUUID();
        await withTransaction(pool, async (client) => {
          await client.query(
            `INSERT INTO hospital_visits (
               id, patient_id, hospital_name, department, doctor_name, visit_date, clinical_notes, geniffy_sync_status
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
            [
              visitId,
              patientId,
              input.hospitalName,
              input.department,
              input.doctorName,
              input.visitDate,
              input.clinicalNotes,
            ]
          );

          await client.query(
            `INSERT INTO diagnoses (id, patient_id, visit_id, diagnosis_text, is_primary, diagnosed_date)
             VALUES ($1, $2, $3, $4, TRUE, $5)`,
            [crypto.randomUUID(), patientId, visitId, input.diagnosis, input.visitDate]
          );

          for (const med of input.medications) {
            await client.query(
              `INSERT INTO medications (
                 id, patient_id, visit_id, drug_name, normalized_drug, dosage, frequency, status, prescribed_date, geniffy_sync_status
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8, 'pending')`,
              [
                crypto.randomUUID(),
                patientId,
                visitId,
                med.drugName,
                normalizeDrugName(med.drugName),
                med.dosage,
                med.frequency,
                input.visitDate,
              ]
            );
          }

          for (const allergy of input.allergies) {
            await client.query(
              `INSERT INTO allergies (
                 id, patient_id, visit_id, allergen, normalized_allergen, drug_class, severity, reaction, reported_hospital, reported_date
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
              [
                crypto.randomUUID(),
                patientId,
                visitId,
                allergy.allergen,
                normalizeDrugName(allergy.allergen),
                getDrugClass(allergy.allergen),
                allergy.severity,
                allergy.reaction,
                input.hospitalName,
                input.visitDate,
              ]
            );
          }

          for (const lab of input.labTests) {
            await client.query(
              `INSERT INTO medical_tests (
                 id, patient_id, visit_id, test_name, normalized_test, result_summary, test_date, hospital_name
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [
                crypto.randomUUID(),
                patientId,
                visitId,
                lab.testName,
                normalizeTestName(lab.testName),
                lab.resultSummary,
                lab.testDate ?? input.visitDate,
                input.hospitalName,
              ]
            );
          }

          await recordAudit(client, patientId, `patient:${patientId}`, "VISIT_ADDED", {
            visitId,
            hospitalName: input.hospitalName,
            visitDate: input.visitDate,
          });
        });

        const clinicalNote = buildClinicalMemoryNote(patient.full_name, input);
        const syncResult = await syncVisitToGeniffy(
          pool,
          patientId,
          patient.full_name,
          visitId,
          clinicalNote
        );

        res.status(201).json({
          visitId,
          hospitalName: input.hospitalName,
          visitDate: input.visitDate,
          geniffySync: syncResult,
          safetyAlerts: {
            allergyClashes,
            duplicateTests,
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/:id/sync/retry",
    requireAuth,
    requirePatientOwnership,
    requireWriteConsent,
    async (req: Request, res: Response, next) => {
      try {
        const patientId = req.auth!.patientId;
        const patientRes = await pool.query<{ full_name: string }>(
          `SELECT full_name FROM patient_profiles WHERE id = $1 AND is_deleted = FALSE`,
          [patientId]
        );
        const patient = patientRes.rows[0];
        if (!patient) {
          throw new HttpError(404, "patient_not_found", "Patient not found.");
        }

        const { rows: pendingOps } = await pool.query<{
          id: string;
          target_id: string;
          payload_text: string;
        }>(
          `SELECT id, target_id, payload_text FROM geniffy_sync_status
           WHERE patient_id = $1 AND op_type = 'remember_visit' AND status IN ('pending', 'failed')`,
          [patientId]
        );

        const results = [];
        for (const op of pendingOps) {
          results.push(
            await syncVisitToGeniffy(pool, patientId, patient.full_name, op.target_id, op.payload_text)
          );
        }

        res.json({ retried: results.length, results });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
