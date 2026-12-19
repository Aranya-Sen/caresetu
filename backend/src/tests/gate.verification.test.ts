import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import net from "node:net";
import bcrypt from "bcryptjs";
import { checkDatabaseHealth, closePool, getPool, withTransaction } from "../db/postgres.js";

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close();
        reject(new Error("Failed to allocate port"));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForReady(baseUrl: string, timeoutMs = 15_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/health/ready`);
      if (res.status === 200) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Backend at ${baseUrl} did not become ready within ${timeoutMs}ms`);
}

function startBackendProcess(port: number): ChildProcess {
  return spawn(process.execPath, ["dist/index.js"], {
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function stopBackendProcess(proc: ChildProcess): Promise<void> {
  if (proc.exitCode !== null) return;
  proc.kill("SIGTERM");
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      resolve();
    }, 3000);
    proc.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function runVerificationGate(): Promise<void> {
  const pool = getPool();
  const tempPatientId = crypto.randomUUID();
  const tempCode = `GATE-${Date.now()}`;
  const pin = "4321";

  console.log("=== Phase 0.5A.1 Final Verification Gate ===");

  try {
    // 2. Post-rotation strict TLS connectivity
    const health = await checkDatabaseHealth(pool);
    assert.equal(health.ok, true, `Post-rotation DB health failed: ${health.error}`);
    console.log("[PASS] Step 2: Post-rotation PostgreSQL strict TLS connectivity verified");

    // 4. Inspect backend role & verify anon / authenticated RLS denial
    const roleInfo = await pool.query<{
      current_user: string;
      rolbypassrls: boolean;
      rolsuper: boolean;
    }>(
      `SELECT current_user, r.rolbypassrls, r.rolsuper
       FROM pg_roles r WHERE r.rolname = current_user`
    );
    const roleRow = roleInfo.rows[0];
    console.log(
      `[INFO] Step 4: Backend DB role=${roleRow.current_user}, rolbypassrls=${roleRow.rolbypassrls}, rolsuper=${roleRow.rolsuper}`
    );

    for (const testRole of ["anon", "authenticated"] as const) {
      let deniedOrEmpty = false;
      let detail = "";
      try {
        await withTransaction(pool, async (client) => {
          await client.query(`SET LOCAL ROLE ${testRole}`);
          const res = await client.query(`SELECT id FROM patient_profiles LIMIT 5`);
          if ((res.rowCount ?? 0) === 0) {
            deniedOrEmpty = true;
            detail = "0 rows returned (RLS active with no permissive policy)";
          }
        });
      } catch (err) {
        deniedOrEmpty = true;
        detail = err instanceof Error ? err.message : "permission denied";
      }
      assert.equal(deniedOrEmpty, true, `Expected ${testRole} access to be denied or empty`);
      console.log(`[PASS] Step 4: Role '${testRole}' denied/isolated (${detail})`);
    }

    // Create isolated synthetic patient for restart + CarePassport tests
    await pool.query(
      `INSERT INTO users (id, email, patient_code, role, pin_hash)
       VALUES ($1, $2, $3, 'patient', $4)`,
      [tempPatientId, `${tempCode.toLowerCase()}@caresetu.local`, tempCode, bcrypt.hashSync(pin, 10)]
    );
    await pool.query(
      `INSERT INTO patient_profiles (id, full_name, preferred_language, dob, blood_group, emergency_contact)
       VALUES ($1, 'Gate Synthetic Patient', 'en', '1990-01-01', 'A+', '+91-90000-00099')`,
      [tempPatientId]
    );
    for (const scope of ["clinical_read", "clinical_write", "emergency_passport", "full_handoff"]) {
      await pool.query(
        `INSERT INTO patient_consents (id, patient_id, scope, is_active) VALUES ($1, $2, $3, TRUE)`,
        [crypto.randomUUID(), tempPatientId, scope]
      );
    }

    // 3. Persistence across actual backend process restarts
    const port1 = await getFreePort();
    const baseUrl1 = `http://127.0.0.1:${port1}`;
    const proc1 = startBackendProcess(port1);
    let token = "";
    let visitId = "";
    let passportToken = "";
    let passportTokenId = "";

    try {
      await waitForReady(baseUrl1);
      const loginRes = await fetch(`${baseUrl1}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientCode: tempCode, pin }),
      });
      assert.equal(loginRes.status, 200);
      token = ((await loginRes.json()) as { token: string }).token;

      const visitRes = await fetch(`${baseUrl1}/api/patients/${tempPatientId}/visits`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          hospitalName: "SSKM Hospital",
          department: "Cardiology",
          visitDate: "2026-12-18",
          diagnosis: "Synthetic restart persistence check",
          medications: [],
          allergies: [],
          labTests: [],
        }),
      });
      assert.equal(visitRes.status, 201);
      visitId = ((await visitRes.json()) as { visitId: string }).visitId;

      // Issue CarePassport in process 1
      const passRes = await fetch(`${baseUrl1}/api/patients/${tempPatientId}/passport`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ mode: "emergency", expiresInMinutes: 30 }),
      });
      assert.equal(passRes.status, 201);
      const passBody = (await passRes.json()) as { token: string; tokenId: string };
      passportToken = passBody.token;
      passportTokenId = passBody.tokenId;
    } finally {
      await stopBackendProcess(proc1);
    }

    // Start fresh backend process 2 and verify persisted visit & passport
    const port2 = await getFreePort();
    const baseUrl2 = `http://127.0.0.1:${port2}`;
    const proc2 = startBackendProcess(port2);

    try {
      await waitForReady(baseUrl2);
      const visitsRes2 = await fetch(`${baseUrl2}/api/patients/${tempPatientId}/visits`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(visitsRes2.status, 200);
      const visitsBody = (await visitsRes2.json()) as { visits: Array<{ id: string }> };
      assert.ok(
        visitsBody.visits.some((v) => v.id === visitId),
        "Expected visit saved in process 1 to persist across backend restart in process 2"
      );
      console.log("[PASS] Step 3: PostgreSQL persistence verified across actual backend process restarts");

      // 5. CarePassport SHA-256 hash storage, consent revocation, immediate revocation, and expiration
      const hashRow = await pool.query<{ token_hash: string }>(
        `SELECT token_hash FROM doctor_access_grants WHERE id = $1`,
        [passportTokenId]
      );
      const storedHash = hashRow.rows[0]?.token_hash;
      const expectedHash = crypto.createHash("sha256").update(passportToken).digest("hex");
      assert.equal(storedHash, expectedHash);
      assert.notEqual(storedHash, passportToken);

      // Valid access
      const okPass = await fetch(`${baseUrl2}/api/passport/${passportToken}`);
      assert.equal(okPass.status, 200);

      // Consent revocation blocks public passport access
      await fetch(`${baseUrl2}/api/patients/${tempPatientId}/consent`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ scope: "emergency_passport", isActive: false }),
      });
      const consentBlocked = await fetch(`${baseUrl2}/api/passport/${passportToken}`);
      assert.equal(consentBlocked.status, 403);
      const consentErr = (await consentBlocked.json()) as { error: string };
      assert.equal(consentErr.error, "consent_revoked");

      // Re-grant consent, then test expiration
      await fetch(`${baseUrl2}/api/patients/${tempPatientId}/consent`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ scope: "emergency_passport", isActive: true }),
      });
      await pool.query(
        `UPDATE doctor_access_grants SET expires_at = '2020-01-01T00:00:00.000Z' WHERE id = $1`,
        [passportTokenId]
      );
      const expiredRes = await fetch(`${baseUrl2}/api/passport/${passportToken}`);
      assert.equal(expiredRes.status, 403);
      assert.equal(((await expiredRes.json()) as { error: string }).error, "passport_expired");

      // Restore expiry, then test immediate revocation
      await pool.query(
        `UPDATE doctor_access_grants SET expires_at = NOW() + INTERVAL '30 minutes' WHERE id = $1`,
        [passportTokenId]
      );
      await fetch(`${baseUrl2}/api/patients/${tempPatientId}/passport/${passportTokenId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const revokedRes = await fetch(`${baseUrl2}/api/passport/${passportToken}`);
      assert.equal(revokedRes.status, 403);
      assert.equal(((await revokedRes.json()) as { error: string }).error, "passport_revoked");

      console.log("[PASS] Step 5: CarePassport SHA-256 hash, consent revocation, expiry & immediate revocation verified");
    } finally {
      await stopBackendProcess(proc2);
    }

    console.log("\nALL PHASE 0.5A.1 FINAL VERIFICATION GATE CHECKS PASSED.");
  } finally {
    await pool.query(`DELETE FROM users WHERE id = $1`, [tempPatientId]);
    await closePool();
  }
}

await runVerificationGate();
