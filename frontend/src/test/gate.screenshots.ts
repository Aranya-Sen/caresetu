import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "../../../backend/node_modules/bcryptjs/index.js";
// @ts-expect-error Resolved relative to frontend/node_modules when executed from backend/
import { chromium } from "../../node_modules/playwright/index.mjs";
import { closePool, getPool } from "../../../backend/src/db/postgres.js";

const FRONTEND_URL = "http://localhost:5173";
const SCREENSHOT_DIR = "C:/Users/sidha/OneDrive/Desktop/caresetu/docs/screenshots";

async function captureAndVerify(): Promise<void> {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const pool = getPool();
  const browser = await chromium.launch({ headless: true });

  const disposableId = crypto.randomUUID();
  const disposableCode = `DISP-${Date.now()}`;
  const pin = "4321";

  try {
    // 1. Capture Light, Dark, and Mobile (375px) screenshots using DEMO-AARAV-01
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    await page.goto(FRONTEND_URL, { waitUntil: "networkidle" });
    await page.getByText("Continuity of Care Across Every Hospital").waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "landing-light.png"), fullPage: true });

    await page.getByRole("button", { name: /Theme: Dark/i }).click();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "landing-dark.png"), fullPage: true });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: /Theme: Light/i }).click();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "landing-mobile.png"), fullPage: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: /Aarav Sen/i }).click();
    await page.getByRole("button", { name: /Sign In/i }).click();
    await page.waitForURL("**/dashboard");
    await page.getByText("Patient Overview").waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "dashboard-light.png"), fullPage: true });

    await page.getByRole("button", { name: /Theme: Dark/i }).click();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "dashboard-dark.png"), fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "dashboard-mobile.png"), fullPage: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: /Theme: Light/i }).click();

    // CareBrief
    await page.getByRole("link", { name: /30s Briefing/i }).first().click();
    await page.getByRole("button", { name: /Generate 30s Briefing/i }).click();
    await page.getByText("Geniffy Briefing Active").waitFor({ timeout: 20_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "carebrief-light.png"), fullPage: true });

    // CareShield
    await page.getByRole("link", { name: /Safety Shield/i }).first().click();
    await page.getByRole("button", { name: /Run Safety Check/i }).click();
    await page.getByText(/Allergy Clash: Amoxicillin/i).first().waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "careshield-light.png"), fullPage: true });

    // CarePassport (without exposing any active token)
    await page.getByRole("link", { name: /CarePassport/i }).first().click();
    await page.getByText("Issued Passports").waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "carepassport-light.png"), fullPage: true });

    // Privacy + Browser Consent Revocation test
    await page.getByRole("link", { name: /Privacy & Memory/i }).first().click();
    await page.getByText("Patient Consent Controls").waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "privacy-light.png"), fullPage: true });

    // Revoke clinical_read in browser, verify Briefing blocks, then re-grant
    await page.getByRole("button", { name: "Revoke" }).first().click();
    await page.getByText("Consent preference updated.").waitFor();

    await page.getByRole("link", { name: /30s Briefing/i }).first().click();
    await page.getByText(/revoked/i).first().waitFor();

    await page.getByRole("link", { name: /Privacy & Memory/i }).first().click();
    await page.getByRole("button", { name: "Grant" }).first().click();
    await page.getByText("Consent preference updated.").waitFor();
    console.log("[PASS] Browser consent revocation & re-grant verified");

    await ctx.close();

    // 2. Disposable synthetic patient: Forget Me deletion in browser
    await pool.query(
      `INSERT INTO users (id, email, patient_code, role, pin_hash)
       VALUES ($1, $2, $3, 'patient', $4)`,
      [disposableId, `${disposableCode.toLowerCase()}@caresetu.local`, disposableCode, bcrypt.hashSync(pin, 10)]
    );
    await pool.query(
      `INSERT INTO patient_profiles (id, full_name, preferred_language, dob, blood_group, emergency_contact)
       VALUES ($1, 'Disposable Test Patient', 'en', '1992-02-02', 'B+', '+91-90000-00088')`,
      [disposableId]
    );
    for (const scope of ["clinical_read", "clinical_write", "emergency_passport", "full_handoff"]) {
      await pool.query(
        `INSERT INTO patient_consents (id, patient_id, scope, is_active) VALUES ($1, $2, $3, TRUE)`,
        [crypto.randomUUID(), disposableId, scope]
      );
    }

    const ctxDisp = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageDisp = await ctxDisp.newPage();
    await pageDisp.goto(FRONTEND_URL, { waitUntil: "networkidle" });
    await pageDisp.getByPlaceholder("DEMO-AARAV-01").fill(disposableCode);
    await pageDisp.getByPlaceholder("••••").fill(pin);
    await pageDisp.getByRole("button", { name: /Sign In/i }).click();
    await pageDisp.waitForURL("**/dashboard");

    await pageDisp.getByRole("link", { name: /Record Visit/i }).first().click();
    await pageDisp.getByPlaceholder("e.g., Acute upper respiratory infection").fill("Disposable visit");
    await pageDisp.getByRole("button", { name: /^Save$/i }).click();
    await pageDisp.getByText("Visit Saved").waitFor({ timeout: 30_000 });

    await pageDisp.getByRole("link", { name: /Privacy & Memory/i }).first().click();
    await pageDisp.getByRole("button", { name: /Delete My History/i }).click();
    await pageDisp.getByPlaceholder(/Type DELETE/i).fill("DELETE");
    await pageDisp.getByRole("dialog").getByRole("button", { name: /Delete My History/i }).click();
    await pageDisp.getByText(/Geniffy memory space and all local clinical records were permanently deleted/i).waitFor({ timeout: 30_000 });
    await ctxDisp.close();
    console.log("[PASS] Browser Forget Me deletion verified on isolated disposable patient");
  } finally {
    await pool.query(`DELETE FROM users WHERE id = $1`, [disposableId]);
    await browser.close();
    await closePool();
  }
}

await captureAndVerify();
