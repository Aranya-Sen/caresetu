import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import { createApp } from "../app.js";
import { checkDatabaseHealth, closePool, getPool, runMigrations } from "../db/postgres.js";
import { seedDatabase } from "../db/seed.js";

async function runPostgresTests(): Promise<void> {
  const pool = getPool();
  const app = createApp(pool);
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    console.log("=== CareSetu Phase 0.5A.1 Supabase PostgreSQL Integration Test ===");

    // 1. Live connectivity & /health/ready
    const health = await checkDatabaseHealth(pool);
    assert.equal(health.ok, true, `Expected DB health ok, got: ${health.error}`);

    const livenessRes = await fetch(`${baseUrl}/health`);
    assert.equal(livenessRes.status, 200);

    const readyRes = await fetch(`${baseUrl}/health/ready`);
    assert.equal(readyRes.status, 200);
    const readyBody = (await readyRes.json()) as { status: string; database: string };
    assert.equal(readyBody.status, "ready");
    assert.equal(readyBody.database, "connected");
    console.log("[PASS] Live PostgreSQL connectivity & /health/ready");

    // 2. Migrations (idempotent twice), all 12 tables, RLS & Seed (idempotent twice)
    const applied1 = await runMigrations(pool);
    const applied2 = await runMigrations(pool);
    assert.ok(applied1.includes("001_initial_schema.sql"));
    assert.ok(applied1.includes("002_enable_rls.sql"));
    assert.deepEqual(applied1, applied2);

    const expectedTables = [
      "users",
      "patient_profiles",
      "patient_consents",
      "hospital_visits",
      "diagnoses",
      "medications",
      "medication_changes",
      "allergies",
      "medical_tests",
      "doctor_access_grants",
      "audit_events",
      "geniffy_sync_status",
    ];
    const rlsRes = await pool.query<{ tablename: string; rowsecurity: boolean }>(
      `SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
      [expectedTables]
    );
    assert.equal(rlsRes.rowCount, expectedTables.length, "All 12 application tables must exist");
    for (const row of rlsRes.rows) {
      assert.equal(row.rowsecurity, true, `Expected RLS enabled on ${row.tablename}`);
    }

    const seedRes1 = await seedDatabase(pool);
    const seedRes2 = await seedDatabase(pool);
    assert.equal(seedRes1.patientsSeeded, 2);
    assert.equal(seedRes2.patientsSeeded, 2);
    console.log("[PASS] Idempotent migrations (12 tables + RLS enabled) & idempotent synthetic seed");

    // 3. Database constraint tests (FK + CHECK)
    await assert.rejects(
      async () => {
        await pool.query(
          `INSERT INTO hospital_visits (id, patient_id, hospital_name, department, visit_date)
           VALUES ($1, $2, 'Test Hospital', 'General', '2026-12-19')`,
          [crypto.randomUUID(), crypto.randomUUID()]
        );
      },
      /foreign key/i,
      "Expected foreign key violation for nonexistent patient_id"
    );

    await assert.rejects(
      async () => {
        await pool.query(
          `INSERT INTO users (id, patient_code, role, pin_hash)
           VALUES ($1, $2, 'invalid_role', 'hash')`,
          [crypto.randomUUID(), `BAD-${Date.now()}`]
        );
      },
      /check constraint/i,
      "Expected CHECK constraint violation for invalid role"
    );
    console.log("[PASS] PostgreSQL FK & CHECK constraints enforced");

    // 4. Auth, Cross-Patient Rejection, Consent & Passport
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientCode: "DEMO-AARAV-01", pin: "9999" }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientCode: "DEMO-AARAV-01", pin: "1234" }),
    });
    assert.equal(goodLogin.status, 200);
    const loginBody = (await goodLogin.json()) as { token: string; patient: { id: string } };
    const aaravId = loginBody.patient.id;
    const meeraId = "22222222-2222-4222-8222-222222222222";

    const crossRes = await fetch(`${baseUrl}/api/patients/${meeraId}/visits`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(crossRes.status, 403);

    // Consent revocation blocks read, re-granting restores it
    const revokeConsent = await fetch(`${baseUrl}/api/patients/${aaravId}/consent`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginBody.token}`,
      },
      body: JSON.stringify({ scope: "clinical_read", isActive: false }),
    });
    assert.equal(revokeConsent.status, 200);

    const blockedVisits = await fetch(`${baseUrl}/api/patients/${aaravId}/visits`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(blockedVisits.status, 403);

    await fetch(`${baseUrl}/api/patients/${aaravId}/consent`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginBody.token}`,
      },
      body: JSON.stringify({ scope: "clinical_read", isActive: true }),
    });
    const allowedVisits = await fetch(`${baseUrl}/api/patients/${aaravId}/visits`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(allowedVisits.status, 200);

    const issueRes = await fetch(`${baseUrl}/api/patients/${aaravId}/passport`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginBody.token}`,
      },
      body: JSON.stringify({ mode: "emergency", expiresInMinutes: 30 }),
    });
    assert.equal(issueRes.status, 201);
    assert.equal(issueRes.headers.get("cache-control"), "no-store");
    const passport = (await issueRes.json()) as { tokenId: string; token: string };

    const readPassport = await fetch(`${baseUrl}/api/passport/${passport.token}`);
    assert.equal(readPassport.status, 200);
    assert.equal(readPassport.headers.get("cache-control"), "no-store");

    await fetch(`${baseUrl}/api/patients/${aaravId}/passport/${passport.tokenId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    const readRevoked = await fetch(`${baseUrl}/api/passport/${passport.token}`);
    assert.equal(readRevoked.status, 403);

    // Clean up test token row
    await pool.query(`DELETE FROM doctor_access_grants WHERE id = $1`, [passport.tokenId]);
    console.log("[PASS] Auth, cross-patient rejection & Care Passport on PostgreSQL");

    console.log("\nALL POSTGRESQL INTEGRATION TESTS PASSED.");
  } finally {
    server.close();
    await closePool();
  }
}

await runPostgresTests();
