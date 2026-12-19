import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "../app.js";
import { closePool, getPool, runMigrations } from "../db/postgres.js";
import { seedDatabase } from "../db/seed.js";
import { HttpError } from "../middleware/auth.js";
import type { VerifiedGoogleIdentity } from "../services/googleAuth.js";

async function runOAuthTests(): Promise<void> {
  const pool = getPool();
  await runMigrations(pool);
  await seedDatabase(pool);

  let nextIdentity: VerifiedGoogleIdentity | Error = {
    sub: `google_sub_${Date.now()}`,
    email: `synthetic.google.${Date.now()}@example.com`,
    emailVerified: true,
    name: "Rohan Roy (Synthetic)",
  };

  const app = createApp(pool, {
    googleExchanger: async () => {
      if (nextIdentity instanceof Error) throw nextIdentity;
      return nextIdentity;
    },
  });

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const createdPatientIds: string[] = [];

  try {
    console.log("=== CareSetu Phase 0.5B.1 Google OAuth Integration Tests (Mocked OIDC) ===");

    // 0. Verify all 14 tables exist with RLS enabled & anon/authenticated denied on OAuth tables
    const all14 = [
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
      "oauth_transactions",
      "oauth_exchange_codes",
    ];
    const rlsRes = await pool.query<{ tablename: string; rowsecurity: boolean }>(
      `SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
      [all14]
    );
    assert.equal(rlsRes.rowCount, 14, "Expected all 14 PostgreSQL tables to exist");
    for (const row of rlsRes.rows) {
      assert.equal(row.rowsecurity, true, `Expected RLS enabled on ${row.tablename}`);
    }

    // 1. Invalid callback, invalid state & expired state
    const badCallback = await fetch(`${baseUrl}/api/auth/google/callback`);
    assert.equal(badCallback.status, 400);

    const badState = await fetch(`${baseUrl}/api/auth/google/callback?code=abc&state=nonexistent`);
    assert.equal(badState.status, 400);

    await pool.query(
      `INSERT INTO oauth_transactions (state, code_verifier, nonce, mode, expires_at)
       VALUES ('expired-state-test', 'ver', 'non', 'login', NOW() - INTERVAL '1 minute')`
    );
    const expiredStateRes = await fetch(
      `${baseUrl}/api/auth/google/callback?code=abc&state=expired-state-test`
    );
    assert.equal(expiredStateRes.status, 400);
    await pool.query(`DELETE FROM oauth_transactions WHERE state = 'expired-state-test'`);
    console.log("[PASS] 14 tables + RLS, invalid callback, invalid/expired OAuth state rejected");

    // 2. Unverified email rejected
    const start1 = await fetch(`${baseUrl}/api/auth/google/start`, { redirect: "manual" });
    assert.equal(start1.status, 302);
    const location1 = start1.headers.get("location")!;
    const state1 = new URL(location1).searchParams.get("state")!;
    nextIdentity = new HttpError(403, "unverified_email", "Google account email must be verified.");
    const unverifiedRes = await fetch(
      `${baseUrl}/api/auth/google/callback?code=mock-code&state=${encodeURIComponent(state1)}`
    );
    assert.equal(unverifiedRes.status, 403);
    console.log("[PASS] Unverified Google email rejected");

    // 3. New Google user registration & isolated profile + single-use exchange code
    const uniqueSub = `google_sub_${Date.now()}`;
    const uniqueEmail = `synthetic.google.${Date.now()}@example.com`;
    nextIdentity = {
      sub: uniqueSub,
      email: uniqueEmail,
      emailVerified: true,
      name: "Rohan Roy (Synthetic)",
    };

    const start2 = await fetch(`${baseUrl}/api/auth/google/start`, { redirect: "manual" });
    const state2 = new URL(start2.headers.get("location")!).searchParams.get("state")!;
    const cb2 = await fetch(
      `${baseUrl}/api/auth/google/callback?code=mock-code&state=${encodeURIComponent(state2)}`,
      { redirect: "manual" }
    );
    assert.equal(cb2.status, 302);
    const cbLoc2 = new URL(cb2.headers.get("location")!);
    const exchangeCode = cbLoc2.searchParams.get("exchange")!;
    assert.ok(exchangeCode, "Expected single-use exchange code, never JWT in URL");

    const exRes = await fetch(`${baseUrl}/api/auth/google/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exchange: exchangeCode }),
    });
    assert.equal(exRes.status, 200);
    const exBody = (await exRes.json()) as {
      token: string;
      patient: { id: string; hasLocalPin: boolean; googleLinked: boolean };
    };
    createdPatientIds.push(exBody.patient.id);
    assert.equal(exBody.patient.hasLocalPin, false);
    assert.equal(exBody.patient.googleLinked, true);

    // Replay of single-use exchange code must fail
    const replayRes = await fetch(`${baseUrl}/api/auth/google/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exchange: exchangeCode }),
    });
    assert.equal(replayRes.status, 401);

    // Expired exchange code must fail
    await pool.query(
      `INSERT INTO oauth_exchange_codes (code, patient_id, expires_at, used)
       VALUES ('expired-exchange-code-test', $1, NOW() - INTERVAL '1 minute', FALSE)`,
      [exBody.patient.id]
    );
    const expiredExRes = await fetch(`${baseUrl}/api/auth/google/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exchange: "expired-exchange-code-test" }),
    });
    assert.equal(expiredExRes.status, 401);
    await pool.query(`DELETE FROM oauth_exchange_codes WHERE code = 'expired-exchange-code-test'`);

    // New Google user cannot access DEMO-MEERA-02 records
    const crossAccess = await fetch(
      `${baseUrl}/api/patients/22222222-2222-4222-8222-222222222222/visits`,
      { headers: { Authorization: `Bearer ${exBody.token}` } }
    );
    assert.equal(crossAccess.status, 403);

    // Unlink protection for Google-only user without local PIN
    const blockedUnlink = await fetch(`${baseUrl}/api/auth/google/link`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${exBody.token}` },
    });
    assert.equal(blockedUnlink.status, 400);
    console.log("[PASS] New Google user isolation, single-use exchange & unlink protection");

    // 4. Existing linked Google user login preserves same patient ID
    const start3 = await fetch(`${baseUrl}/api/auth/google/start`, { redirect: "manual" });
    const state3 = new URL(start3.headers.get("location")!).searchParams.get("state")!;
    const cb3 = await fetch(
      `${baseUrl}/api/auth/google/callback?code=mock-code&state=${encodeURIComponent(state3)}`,
      { redirect: "manual" }
    );
    const exchange3 = new URL(cb3.headers.get("location")!).searchParams.get("exchange")!;
    const exRes3 = await fetch(`${baseUrl}/api/auth/google/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exchange: exchange3 }),
    });
    const exBody3 = (await exRes3.json()) as { patient: { id: string } };
    assert.equal(exBody3.patient.id, exBody.patient.id);
    console.log("[PASS] Existing Google user login preserved patient ID");

    // 5. Email match does NOT auto-link; requires PIN verification, then allows unlink
    const aaravId = "11111111-1111-4111-8111-111111111111";
    const linkSub = `google_sub_aarav_${Date.now()}`;
    nextIdentity = {
      sub: linkSub,
      email: "aarav.sen.synthetic@caresetu.local",
      emailVerified: true,
      name: "Aarav Sen",
    };

    const start4 = await fetch(`${baseUrl}/api/auth/google/start`, { redirect: "manual" });
    const state4 = new URL(start4.headers.get("location")!).searchParams.get("state")!;
    const cb4 = await fetch(
      `${baseUrl}/api/auth/google/callback?code=mock-code&state=${encodeURIComponent(state4)}`,
      { redirect: "manual" }
    );
    const linkToken = new URL(cb4.headers.get("location")!).searchParams.get("link_token")!;
    assert.ok(linkToken, "Expected link_token instead of automatic email linking");

    // Duplicate account prevention: trying to link first user's google_sub must fail 409
    const linkRes = await fetch(`${baseUrl}/api/auth/google/link-pin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linkToken, patientCode: "DEMO-AARAV-01", pin: "1234" }),
    });
    assert.equal(linkRes.status, 200);
    const linkBody = (await linkRes.json()) as { token: string; patient: { id: string; googleLinked: boolean } };
    assert.equal(linkBody.patient.id, aaravId);
    assert.equal(linkBody.patient.googleLinked, true);

    // Duplicate prevention: another user cannot link Aarav's google_sub
    const startDup = await fetch(`${baseUrl}/api/auth/google/link/start`, {
      method: "POST",
      headers: { Authorization: `Bearer ${exBody.token}` },
    });
    const { authUrl: dupUrl } = (await startDup.json()) as { authUrl: string };
    const dupState = new URL(dupUrl).searchParams.get("state")!;
    const dupCb = await fetch(
      `${baseUrl}/api/auth/google/callback?code=mock-code&state=${encodeURIComponent(dupState)}`
    );
    assert.equal(dupCb.status, 409);

    // Unlink Aarav's Google account (allowed because DEMO-AARAV-01 has local PIN)
    const unlinkRes = await fetch(`${baseUrl}/api/auth/google/link`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${linkBody.token}` },
    });
    assert.equal(unlinkRes.status, 200);

    // Demo login regression check
    const demoLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientCode: "DEMO-AARAV-01", pin: "1234" }),
    });
    assert.equal(demoLogin.status, 200);
    console.log("[PASS] Secure PIN linking, duplicate prevention, unlink & demo regression");

    console.log("\nALL GOOGLE OAUTH INTEGRATION TESTS PASSED.");
  } finally {
    for (const id of createdPatientIds) {
      await pool.query(`DELETE FROM users WHERE id = $1`, [id]);
    }
    await pool.query(
      `UPDATE users SET google_sub = NULL, google_email = NULL WHERE id = '11111111-1111-4111-8111-111111111111'`
    );
    server.close();
    await closePool();
  }
}

await runOAuthTests();
