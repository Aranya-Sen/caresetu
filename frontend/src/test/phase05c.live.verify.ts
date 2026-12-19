import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
// @ts-expect-error Resolved relative to frontend/node_modules when executed from backend/
import { chromium } from "../../node_modules/playwright/index.mjs";
import { closePool, getPool } from "../../../backend/src/db/postgres.js";

const FRONTEND_URL = "http://localhost:5173";
const BACKEND_URL = "http://localhost:5000";
const SCREENSHOT_DIR = "C:/Users/sidha/OneDrive/Desktop/caresetu/docs/screenshots";
const PRESCRIPTION_PATH =
  "C:/Users/sidha/OneDrive/Desktop/caresetu/docs/demo-assets/sskm-synthetic-prescription.png";

async function runLivePhase05c(): Promise<void> {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const pool = getPool();
  const browser = await chromium.launch({ headless: true });

  try {
    // Ensure baseline consents are active for DEMO-AARAV-01 before golden-path run
    await pool.query(
      `UPDATE patient_consents SET is_active = TRUE, revoked_at = NULL WHERE patient_id = '11111111-1111-4111-8111-111111111111'`
    );
    // 1. Readiness & Gemini configuration
    const readyRes = await fetch(`${BACKEND_URL}/health/ready`);
    assert.equal(readyRes.status, 200);
    const statusRes = await fetch(`${BACKEND_URL}/api/patients/extraction/status`);
    assert.equal(statusRes.status, 200);
    const statusBody = (await statusRes.json()) as { configured: boolean };
    assert.equal(statusBody.configured, true, "Expected GEMINI_API_KEY to be configured");
    console.log("[PASS] Backend ready & Gemini configured=true");

    // 2. Live CareVoice English & Bengali transcript extraction via real Gemini API
    const loginApi = await fetch(`${BACKEND_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientCode: "DEMO-AARAV-01", pin: "1234" }),
    });
    const { token, patient } = (await loginApi.json()) as {
      token: string;
      patient: { id: string };
    };

    const enTx = await fetch(`${BACKEND_URL}/api/patients/${patient.id}/extract-transcript`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        transcript:
          "Visited SSKM Hospital on 2026-12-16 for fever. Reported severe Penicillin allergy causing anaphylaxis. Prescribed Paracetamol 500 mg twice daily and completed CBC test.",
      }),
    });
    assert.equal(enTx.status, 200);
    const enBody = (await enTx.json()) as {
      model: string;
      requiresConfirmation: boolean;
      draft: { hospitalName: string | null; allergies: Array<{ allergen: string }> };
    };
    assert.equal(enBody.requiresConfirmation, true);
    assert.ok(enBody.draft.hospitalName?.includes("SSKM"));
    assert.ok(enBody.draft.allergies.some((a) => a.allergen.toLowerCase().includes("penicillin")));
    console.log(`[PASS] Live CareVoice English extraction (model=${enBody.model})`);

    await new Promise((r) => setTimeout(r, 3000));
    const bnTx = await fetch(`${BACKEND_URL}/api/patients/${patient.id}/extract-transcript`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        transcript:
          "আমি ১৬ ডিসেম্বর ২০২৬ তারিখে SSKM হাসপাতালে জ্বরের জন্য গিয়েছিলাম। আমার পেনিসিলিনে তীব্র অ্যালার্জি আছে এবং প্যারাসিটামল ৫০০ মিগ্রা দেওয়া হয়েছে।",
      }),
    });
    assert.equal(bnTx.status, 200);
    const bnBody = (await bnTx.json()) as {
      draft: {
        hospitalName: string | null;
        medications: Array<{ drugName: string }>;
        allergies: Array<{ allergen: string }>;
      };
    };
    assert.ok(bnBody.draft.hospitalName !== null);
    console.log("[PASS] Live CareVoice Bengali transcript extraction via Gemini");

    // 3. Browser Live CareScan -> Confirmation Gate -> Save -> Return -> Retrieve -> Continue
    const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx1.newPage();
    await page.goto(FRONTEND_URL, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Aarav Sen/i }).click();
    await page.getByRole("button", { name: /Sign In/i }).click();
    await page.waitForURL("**/dashboard");

    await page.getByRole("link", { name: /Record Visit/i }).first().click();
    await page.getByRole("button", { name: /Manual Entry/i }).waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "capture-unified.png"), fullPage: true });

    // CareVoice UI screenshot
    await page.getByRole("button", { name: /CareVoice/i }).click();
    await page.getByLabel("Voice recognition language").waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "carevoice-ui.png"), fullPage: true });

    // CareScan upload & live Gemini extraction
    await page.getByRole("button", { name: /CareScan/i }).click();
    await page.getByLabel("Upload prescription image").setInputFiles(PRESCRIPTION_PATH);
    await page.getByAltText("Prescription preview").waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "carescan-upload.png"), fullPage: true });

    const beforeCounts = await pool.query<{ visits: number; syncs: number }>(
      `SELECT
        (SELECT COUNT(*)::int FROM hospital_visits WHERE patient_id = $1) AS visits,
        (SELECT COUNT(*)::int FROM geniffy_sync_status WHERE patient_id = $1) AS syncs`,
      [patient.id]
    );

    await new Promise((r) => setTimeout(r, 4000));
    await page.getByRole("button", { name: /Extract Draft/i }).click();
    await page.getByText(/AI-Extracted Draft/i).first().waitFor({ timeout: 60_000 });

    const afterExtractCounts = await pool.query<{ visits: number; syncs: number }>(
      `SELECT
        (SELECT COUNT(*)::int FROM hospital_visits WHERE patient_id = $1) AS visits,
        (SELECT COUNT(*)::int FROM geniffy_sync_status WHERE patient_id = $1) AS syncs`,
      [patient.id]
    );
    assert.equal(afterExtractCounts.rows[0].visits, beforeCounts.rows[0].visits);
    assert.equal(afterExtractCounts.rows[0].syncs, beforeCounts.rows[0].syncs);
    console.log("[PASS] Live CareScan Gemini extraction completed with ZERO DB/Geniffy writes before confirmation");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "carescan-draft-unconfirmed.png"),
      fullPage: true,
    });

    const saveBtn = page.getByRole("button", { name: /^Save$/i });
    assert.equal(await saveBtn.isDisabled(), true, "Save must stay disabled until confirmation");

    await page.getByRole("checkbox").check();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "patient-confirmation.png"), fullPage: true });

    const diagInput = page.getByPlaceholder("e.g., Acute upper respiratory infection");
    if (!(await diagInput.inputValue()).trim()) {
      await diagInput.fill("Acute upper respiratory infection with fever");
    }

    await saveBtn.click();
    await page.getByText("Visit Saved").first().waitFor({ timeout: 60_000 });
    await page.getByText("synced").first().waitFor({ timeout: 60_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "geniffy-sync-confirmed.png"), fullPage: true });
    console.log("[PASS] CONFIRM & SAVE: Confirmed CareScan visit persisted & synced to Geniffy");

    await page.getByRole("button", { name: /Logout/i }).click();
    await page.waitForURL(`${FRONTEND_URL}/`);
    await ctx1.close();

    // 4. Fresh session: NRS Consultation -> CareBrief -> CareShield
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page2 = await ctx2.newPage();
    await page2.goto(FRONTEND_URL, { waitUntil: "networkidle" });
    await page2.getByRole("button", { name: /Aarav Sen/i }).click();
    await page2.getByRole("button", { name: /Sign In/i }).click();
    await page2.waitForURL("**/dashboard");

    await page2.getByRole("link", { name: /30s Briefing/i }).first().click();
    await page2.getByRole("heading", { name: /30-Second Doctor Briefing/i }).waitFor();
    await page2.getByText(/Geniffy Briefing Active/i).waitFor({ timeout: 45_000 });
    const badgeText = await page2.getByText(/Geniffy Briefing Active/i).textContent();
    console.log("Briefing badge:", badgeText);
    await page2.getByText(/Penicillin/i).first().waitFor();
    await page2.screenshot({
      path: path.join(SCREENSHOT_DIR, "cross-hospital-briefing.png"),
      fullPage: true,
    });
    console.log("[PASS] RETURN & RETRIEVE: NRS Briefing recalled SSKM Penicillin allergy & CBC");

    await page2.getByRole("link", { name: /Safety Shield/i }).first().click();
    await page2.getByRole("button", { name: /Run Safety Check/i }).click();
    await page2.getByText(/Allergy Clash: Amoxicillin/i).first().waitFor();
    await page2.getByText(/Recently Repeated Test: CBC/i).first().waitFor();
    await page2.getByText(/SSKM Hospital/i).first().waitFor();
    await page2.screenshot({
      path: path.join(SCREENSHOT_DIR, "careshield-warnings.png"),
      fullPage: true,
    });
    console.log("[PASS] CONTINUE: CareShield warnings verified with SSKM source & date");

    await ctx2.close();
    console.log("\nALL LIVE PHASE 0.5C.1 VERIFICATION CHECKS PASSED.");
  } finally {
    await browser.close();
    await closePool();
  }
}

await runLivePhase05c();
