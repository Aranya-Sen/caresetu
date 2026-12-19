import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import bcrypt from "bcryptjs";
import type { Pool } from "pg";
import { closePool, getPool, runMigrations, withTransaction } from "./postgres.js";

export interface SeedResult {
  patientsSeeded: number;
  demoPatientCodes: string[];
}

function deterministicUuid(seed: string): string {
  const hex = crypto.createHash("sha256").update(seed).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Seeds two fictional patients with deterministic UUIDs and active baseline consents.
 * Does NOT pre-seed Aarav Sen's SSKM -> NRS demo visit.
 */
export async function seedDatabase(pool: Pool): Promise<SeedResult> {
  const demoPatients = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      patientCode: "DEMO-AARAV-01",
      email: "aarav.sen.synthetic@caresetu.local",
      fullName: "Aarav Sen",
      preferredLanguage: "en",
      dob: "1988-04-12",
      bloodGroup: "O+",
      emergencyContact: "+91-90000-00001 (Synthetic)",
      pin: "1234",
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      patientCode: "DEMO-MEERA-02",
      email: "meera.das.synthetic@caresetu.local",
      fullName: "Meera Das",
      preferredLanguage: "bn",
      dob: "1976-11-03",
      bloodGroup: "B+",
      emergencyContact: "+91-90000-00002 (Synthetic)",
      pin: "5678",
    },
  ];

  const scopes = ["clinical_read", "clinical_write", "emergency_passport", "full_handoff"] as const;

  await withTransaction(pool, async (client) => {
    for (const p of demoPatients) {
      const pinHash = bcrypt.hashSync(p.pin, 10);
      await client.query(
        `INSERT INTO users (id, email, patient_code, role, pin_hash, has_local_pin, is_active)
         VALUES ($1, $2, $3, 'patient', $4, TRUE, TRUE)
         ON CONFLICT (id) DO UPDATE SET
           email = EXCLUDED.email,
           patient_code = EXCLUDED.patient_code,
           has_local_pin = TRUE,
           is_active = TRUE`,
        [p.id, p.email, p.patientCode, pinHash]
      );

      await client.query(
        `INSERT INTO patient_profiles (id, full_name, preferred_language, dob, blood_group, emergency_contact, is_deleted)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE)
         ON CONFLICT (id) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           preferred_language = EXCLUDED.preferred_language,
           is_deleted = FALSE,
           updated_at = NOW()`,
        [p.id, p.fullName, p.preferredLanguage, p.dob, p.bloodGroup, p.emergencyContact]
      );

      for (const scope of scopes) {
        await client.query(
          `INSERT INTO patient_consents (id, patient_id, scope, granted_to_hospital, is_active)
           VALUES ($1, $2, $3, '*', TRUE)
           ON CONFLICT (patient_id, scope, granted_to_hospital) DO NOTHING`,
          [deterministicUuid(`${p.id}:${scope}`), p.id, scope]
        );
      }
    }

    // Baseline Medical College Kolkata visit for Meera Das (second synthetic patient)
    const meeraId = "22222222-2222-4222-8222-222222222222";
    const meeraVisitId = "33333333-3333-4333-8333-333333333331";
    const existing = await client.query(`SELECT id FROM hospital_visits WHERE id = $1`, [
      meeraVisitId,
    ]);

    if (existing.rowCount === 0) {
      await client.query(
        `INSERT INTO hospital_visits (
           id, patient_id, hospital_name, department, doctor_name, visit_date, clinical_notes, geniffy_sync_status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
        [
          meeraVisitId,
          meeraId,
          "Medical College Kolkata",
          "Endocrinology",
          "Dr. S. Chatterjee (Synthetic)",
          "2026-12-10",
          "Synthetic baseline record for second demo patient.",
        ]
      );

      await client.query(
        `INSERT INTO diagnoses (id, patient_id, visit_id, diagnosis_text, is_primary, diagnosed_date)
         VALUES ($1, $2, $3, $4, TRUE, $5)`,
        [
          "33333333-3333-4333-8333-333333333332",
          meeraId,
          meeraVisitId,
          "Type 2 Diabetes Mellitus (follow-up)",
          "2026-12-10",
        ]
      );

      await client.query(
        `INSERT INTO medications (
           id, patient_id, visit_id, drug_name, normalized_drug, dosage, frequency, status, prescribed_date, geniffy_sync_status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8, 'pending')`,
        [
          "44444444-4444-4444-8444-444444444441",
          meeraId,
          meeraVisitId,
          "Metformin",
          "metformin",
          "500 mg",
          "twice daily",
          "2026-12-10",
        ]
      );

      await client.query(
        `INSERT INTO medical_tests (
           id, patient_id, visit_id, test_name, normalized_test, result_summary, test_date, hospital_name
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          "55555555-5555-4555-8555-555555555551",
          meeraId,
          meeraVisitId,
          "HbA1c",
          "hba1c",
          "7.4% (synthetic)",
          "2026-12-10",
          "Medical College Kolkata",
        ]
      );
    }
  });

  return {
    patientsSeeded: demoPatients.length,
    demoPatientCodes: demoPatients.map((p) => p.patientCode),
  };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const pool = getPool();
  try {
    await runMigrations(pool);
    const result = await seedDatabase(pool);
    console.log(
      `Seeded ${result.patientsSeeded} synthetic patients: ${result.demoPatientCodes.join(", ")}`
    );
  } finally {
    await closePool();
  }
}
