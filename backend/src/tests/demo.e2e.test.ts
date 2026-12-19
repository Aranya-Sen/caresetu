import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import { createApp } from "../app.js";
import { closePool, getPool, runMigrations } from "../db/postgres.js";
import { forget } from "../services/memory.js";

/**
 * Live Buildathon Demo Scenario (Postgres + Geniffy):
 * SAVE (SSKM) -> RETURN (fresh session) -> RETRIEVE (NRS briefing) -> CONTINUE (Safety Shield, Med Correction, Delete)
 */
async function runDemoE2E(): Promise<void> {
  const pool = getPool();
  await runMigrations(pool);

  const patientId = crypto.randomUUID();
  const patientCode = `DEMO-${Date.now()}`;
  const pin = "1234";

  await pool.query(
    `INSERT INTO users (id, email, patient_code, role, pin_hash)
     VALUES ($1, $2, $3, 'patient', $4)`,
    [patientId, `${patientCode.toLowerCase()}@caresetu.local`, patientCode, bcrypt.hashSync(pin, 10)]
  );

  await pool.query(
    `INSERT INTO patient_profiles (id, full_name, preferred_language, dob, blood_group, emergency_contact)
     VALUES ($1, 'Aarav Sen', 'en', '1988-04-12', 'O+', '+91-90000-00001')`,
    [patientId]
  );

  for (const scope of ["clinical_read", "clinical_write", "emergency_passport", "full_handoff"]) {
    await pool.query(
      `INSERT INTO patient_consents (id, patient_id, scope, is_active) VALUES ($1, $2, $3, TRUE)`,
      [crypto.randomUUID(), patientId, scope]
    );
  }

  const app = createApp(pool);
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    console.log("=== CareSetu Live Buildathon Demo E2E (PostgreSQL + Geniffy) ===");

    const login1 = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientCode, pin }),
    });
    assert.equal(login1.status, 200);
    const { token: token1 } = (await login1.json()) as { token: string };

    const sskmVisit = await fetch(`${baseUrl}/api/patients/${patientId}/visits`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        hospitalName: "SSKM Hospital",
        department: "General Medicine",
        doctorName: "Dr. R. Sen (Synthetic)",
        visitDate: "2026-12-16",
        diagnosis: "Acute upper respiratory infection",
        medications: [
          { drugName: "Paracetamol", dosage: "500 mg", frequency: "twice daily" },
        ],
        allergies: [
          { allergen: "Penicillin", severity: "severe", reaction: "Anaphylaxis / hives" },
        ],
        labTests: [
          { testName: "CBC", resultSummary: "WBC 9,200/uL (Synthetic)", testDate: "2026-12-16" },
        ],
      }),
    });
    assert.equal(sskmVisit.status, 201);
    const visitResult = (await sskmVisit.json()) as {
      geniffySync: { status: string; sourceId: string };
    };
    assert.equal(visitResult.geniffySync.status, "synced");
    console.log(`[1/5] SAVE at SSKM Hospital: synced (sourceId=${visitResult.geniffySync.sourceId})`);

    const login2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientCode, pin }),
    });
    const { token: token2 } = (await login2.json()) as { token: string };

    const briefingRes = await fetch(
      `${baseUrl}/api/patients/${patientId}/briefing?reason=SSKM+penicillin+allergy+CBC+Paracetamol`,
      { headers: { Authorization: `Bearer ${token2}` } }
    );
    assert.equal(briefingRes.status, 200);
    const briefing = (await briefingRes.json()) as {
      timing?: { geniffyRecallMs: number; totalBriefingMs: number };
      recalledGeniffyNotes: { available: boolean; isEmpty: boolean; notes: string; trustLevel: string };
    };
    assert.equal(briefing.recalledGeniffyNotes.available, true);
    assert.equal(briefing.recalledGeniffyNotes.isEmpty, false);
    assert.equal(briefing.recalledGeniffyNotes.trustLevel, "untrusted_factual_notes");
    assert.ok(briefing.recalledGeniffyNotes.notes.toLowerCase().includes("penicillin"));
    console.log(
      `[2/5] RETURN & RETRIEVE at NRS Hospital: Geniffy briefing recalled SSKM penicillin allergy & CBC (geniffyRecallMs=${briefing.timing?.geniffyRecallMs}, totalBriefingMs=${briefing.timing?.totalBriefingMs})`
    );

    const safetyRes = await fetch(`${baseUrl}/api/patients/${patientId}/safety-check`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token2}`,
      },
      body: JSON.stringify({
        proposedMedications: ["Amoxicillin 500 mg"],
        proposedTests: ["CBC"],
        referenceDate: "2026-12-19",
      }),
    });
    assert.equal(safetyRes.status, 200);
    const safety = (await safetyRes.json()) as {
      allergyClashAlerts: Array<{ reportedHospital: string }>;
      duplicateTestAlerts: Array<{ elapsedDays: number }>;
    };
    assert.equal(safety.allergyClashAlerts.length, 1);
    assert.equal(safety.allergyClashAlerts[0].reportedHospital, "SSKM Hospital");
    assert.equal(safety.duplicateTestAlerts.length, 1);
    assert.equal(safety.duplicateTestAlerts[0].elapsedDays, 3);
    console.log("[3/5] CONTINUE Safety Shield: Flagged Amoxicillin clash & 3-day-old CBC from SSKM");

    const medsRes = await fetch(`${baseUrl}/api/patients/${patientId}/medications`, {
      headers: { Authorization: `Bearer ${token2}` },
    });
    const { medications } = (await medsRes.json()) as {
      medications: Array<{ id: string; drug_name: string }>;
    };
    const paracetamol = medications.find((m) => m.drug_name === "Paracetamol");
    assert.ok(paracetamol);

    const patchRes = await fetch(
      `${baseUrl}/api/patients/${patientId}/medications/${paracetamol.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token2}`,
        },
        body: JSON.stringify({
          status: "changed",
          dosage: "650 mg",
          correctionNote: "Updated to 650 mg at NRS Hospital",
        }),
      }
    );
    assert.equal(patchRes.status, 200);
    const patchBody = (await patchRes.json()) as {
      geniffySync: { status: string; memoryId: number | null };
    };
    assert.equal(patchBody.geniffySync.status, "synced");
    assert.ok(patchBody.geniffySync.memoryId !== null);
    console.log(`[4/5] MEDICATION CORRECTION: synced (memoryId=${patchBody.geniffySync.memoryId})`);

    const delRes = await fetch(`${baseUrl}/api/patients/${patientId}/memory`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token2}` },
    });
    assert.equal(delRes.status, 200);
    const delBody = (await delRes.json()) as { deleted: boolean; geniffyDeleted: boolean; localRecordsDeleted: boolean };
    assert.equal(delBody.deleted, true);
    assert.equal(delBody.geniffyDeleted, true);
    assert.equal(delBody.localRecordsDeleted, true);
    console.log("[5/5] MEMORY DELETION: Geniffy space + PostgreSQL clinical records deleted");

    console.log("\nALL LIVE BUILDATHON DEMO E2E CHECKS PASSED.");
  } finally {
    await Promise.allSettled([
      forget(patientId),
      pool.query(`DELETE FROM users WHERE id = $1`, [patientId]),
    ]);
    server.close();
    await closePool();
  }
}

await runDemoE2E();
