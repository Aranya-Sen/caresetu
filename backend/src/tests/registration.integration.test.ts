import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { Server } from "node:http";
import { createApp } from "../app.js";
import { closePool, getPool, runMigrations } from "../db/postgres.js";

async function startTestServer(): Promise<{ server: Server; baseUrl: string }> {
  const pool = getPool();
  await runMigrations(pool);
  const app = createApp(pool);
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to bind test server");
  }
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

async function run(): Promise<void> {
  const pool = getPool();
  const { server, baseUrl } = await startTestServer();
  const testEmail = `reg-test-${crypto.randomBytes(4).toString("hex")}@example.com`;
  let createdPatientId: string | null = null;

  try {
    // 1. Register new patient
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Synthetic Registration User",
        email: testEmail,
        password: "StrongPassword123!",
        preferredLanguage: "en",
        acceptTerms: true,
      }),
    });
    assert.equal(regRes.status, 201, "Expected 201 on registration");
    const regJson = (await regRes.json()) as {
      token: string;
      patient: { id: string; patientCode: string; role: string };
    };
    createdPatientId = regJson.patient.id;
    assert.match(regJson.patient.patientCode, /^CS-[A-F0-9]{8}$/);
    assert.equal(regJson.patient.role, "patient");

    // 2. Duplicate email rejected with 409
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Duplicate User",
        email: testEmail.toUpperCase(),
        password: "StrongPassword123!",
        preferredLanguage: "en",
        acceptTerms: true,
      }),
    });
    assert.equal(dupRes.status, 409, "Duplicate email must be rejected");

    // 3. Safe consent defaults: clinical_read=true, others=false
    const consentRes = await pool.query<{ scope: string; is_active: boolean }>(
      `SELECT scope, is_active FROM patient_consents WHERE patient_id = $1`,
      [createdPatientId]
    );
    const consentMap = new Map(
      consentRes.rows.map((r: { scope: string; is_active: boolean }) => [r.scope, r.is_active])
    );
    assert.equal(consentMap.get("clinical_read"), true);
    assert.equal(consentMap.get("clinical_write"), false);
    assert.equal(consentMap.get("emergency_passport"), false);
    assert.equal(consentMap.get("full_handoff"), false);

    // 4. Login via email + password succeeds
    const loginEmailRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientCode: testEmail,
        password: "StrongPassword123!",
      }),
    });
    assert.equal(loginEmailRes.status, 200, "Expected login by email to succeed");

    // 5. Login via patient code + password succeeds
    const loginCodeRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientCode: regJson.patient.patientCode,
        pin: "StrongPassword123!",
      }),
    });
    assert.equal(loginCodeRes.status, 200, "Expected login by patientCode to succeed");

    // 6. New patient starts with 0 visits
    const visitsRes = await fetch(`${baseUrl}/api/patients/${createdPatientId}/visits`, {
      headers: { Authorization: `Bearer ${regJson.token}` },
    });
    assert.equal(visitsRes.status, 200);
    const visitsJson = (await visitsRes.json()) as { visits: unknown[] };
    assert.equal(visitsJson.visits.length, 0, "New patient must start with 0 visits");

    // 7. Weak password rejected
    const weakRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Weak User",
        email: `weak-${crypto.randomBytes(3).toString("hex")}@example.com`,
        password: "short",
        preferredLanguage: "en",
        acceptTerms: true,
      }),
    });
    assert.equal(weakRes.status, 400, "Weak password must be rejected");

    console.log("[PASS] Patient registration, consent defaults, email/code login, duplicate & validation tests");
  } finally {
    if (createdPatientId) {
      await pool.query(`DELETE FROM users WHERE id = $1`, [createdPatientId]);
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closePool();
  }
}

run().catch((err) => {
  console.error("[FAIL] Registration integration test failed:", err);
  process.exit(1);
});
