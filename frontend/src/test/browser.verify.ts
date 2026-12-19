import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const FRONTEND_URL = "http://localhost:5173";
const BACKEND_URL = "http://localhost:5000";
const SCREENSHOT_DIR =
  "C:/Users/sidha/.gemini/antigravity/brain/27b8288b-e24a-41b2-aed5-434e0bf4bbcd/scratch/screenshots";

async function runBrowserVerification(): Promise<void> {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  // 1. Verify /health and /health/ready
  const healthRes = await fetch(`${BACKEND_URL}/health`);
  assert.equal(healthRes.status, 200);
  const readyRes = await fetch(`${BACKEND_URL}/health/ready`);
  assert.equal(readyRes.status, 200);
  const readyJson = (await readyRes.json()) as { status: string; database: string };
  assert.equal(readyJson.status, "ready");
  assert.equal(readyJson.database, "connected");
  console.log("[PASS] Backend /health & /health/ready verified");

  const browser = await chromium.launch({ headless: true });
  const consoleErrors: string[] = [];

  try {
    // 2. Responsive checks at 375px, 768px, 1440px on Landing + Dark/Light + Bengali/English
    const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx1.newPage();
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto(FRONTEND_URL, { waitUntil: "networkidle" });
    await page.getByText("Continuity of Care Across Every Hospital").waitFor();

    // Check 1440px desktop overflow & screenshot
    const overflow1440 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    assert.equal(overflow1440, false, "Horizontal overflow detected at 1440px");
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "landing-1440.png"), fullPage: true });

    // Check 768px tablet overflow & screenshot
    await page.setViewportSize({ width: 768, height: 1024 });
    const overflow768 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    assert.equal(overflow768, false, "Horizontal overflow detected at 768px");
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "landing-768.png"), fullPage: true });

    // Check 375px mobile overflow & screenshot
    await page.setViewportSize({ width: 375, height: 812 });
    const overflow375 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    assert.equal(overflow375, false, "Horizontal overflow detected at 375px");
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "landing-375.png"), fullPage: true });

    await page.setViewportSize({ width: 1440, height: 900 });

    // Test Bengali & English switch + Dark mode
    await page.getByRole("button", { name: /Toggle language/i }).click();
    await page.getByText("প্রতিটি হাসপাতালে চিকিৎসার ধারাবাহিকতা").waitFor();
    await page.getByRole("button", { name: /Toggle language/i }).click();
    await page.getByText("Continuity of Care Across Every Hospital").waitFor();

    await page.getByRole("button", { name: /Theme: Dark/i }).click();
    const isDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    assert.equal(isDark, true);
    await page.getByRole("button", { name: /Theme: Light/i }).click();
    console.log("[PASS] Responsive (375/768/1440), Bengali/English, and Dark/Light verified");

    // 3. Login as DEMO-AARAV-01 & record SSKM visit
    await page.getByRole("button", { name: /Aarav Sen/i }).click();
    await page.getByRole("button", { name: /Sign In/i }).click();
    await page.waitForURL("**/dashboard");
    await page.getByText("Patient Overview").waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "dashboard-1440.png"), fullPage: true });

    await page.getByRole("link", { name: /Record Visit/i }).first().click();
    await page.getByPlaceholder("e.g., Acute upper respiratory infection").fill("Acute fever and cough");
    await page.getByRole("button", { name: /Add Medication/i }).click();
    await page.getByPlaceholder("Drug name").fill("Paracetamol");
    await page.getByPlaceholder("Dosage (e.g. 500 mg)").fill("500 mg");

    await page.getByRole("button", { name: /Add Allergy/i }).click();
    await page.getByPlaceholder("Allergen (e.g. Penicillin)").fill("Penicillin");
    await page.getByPlaceholder("Reaction (e.g. Anaphylaxis)").fill("Anaphylaxis");

    await page.getByRole("button", { name: /Add Test/i }).click();
    await page.getByPlaceholder("Test name (e.g. CBC)").fill("CBC");
    await page.getByPlaceholder("Result summary").fill("WBC 9,200/uL (Synthetic)");

    await page.getByRole("button", { name: /^Save$/i }).click();
    await page.getByText("Visit Saved").waitFor({ timeout: 30_000 });
    await page.getByText("synced").first().waitFor({ timeout: 30_000 });
    console.log("[PASS] SAVE: SSKM visit saved and synced to Geniffy in browser");

    // Logout & close context 1
    await page.getByRole("button", { name: /Logout/i }).click();
    await page.waitForURL(`${FRONTEND_URL}/`);
    await ctx1.close();

    // 4. Fresh browser session (RETURN -> RETRIEVE -> CONTINUE)
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page2 = await ctx2.newPage();
    page2.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page2.goto(FRONTEND_URL, { waitUntil: "networkidle" });
    await page2.getByRole("button", { name: /Aarav Sen/i }).click();
    await page2.getByRole("button", { name: /Sign In/i }).click();
    await page2.waitForURL("**/dashboard");

    // CareBrief
    await page2.getByRole("link", { name: /30s Briefing/i }).first().click();
    await page2.getByRole("button", { name: /Generate 30s Briefing/i }).click();
    await page2.getByText("Geniffy Briefing Active").waitFor({ timeout: 20_000 });
    await page2.getByText(/Penicillin/i).first().waitFor();
    await page2.screenshot({ path: path.join(SCREENSHOT_DIR, "briefing-1440.png"), fullPage: true });
    console.log("[PASS] RETURN & RETRIEVE: Geniffy 30s Briefing verified in fresh session");

    // CareShield
    await page2.getByRole("link", { name: /Safety Shield/i }).first().click();
    await page2.getByRole("button", { name: /Run Safety Check/i }).click();
    await page2.getByText(/Allergy Clash: Amoxicillin/i).first().waitFor();
    await page2.getByText(/Recently Repeated Test: CBC/i).first().waitFor();
    await page2.screenshot({ path: path.join(SCREENSHOT_DIR, "safety-1440.png"), fullPage: true });
    console.log("[PASS] CONTINUE: CareShield allergy clash & duplicate test warnings verified");

    // Medication correction
    await page2.getByRole("link", { name: /Medications/i }).first().click();
    await page2.getByRole("button", { name: /Correct/i }).first().click();
    await page2.getByPlaceholder("New dosage (e.g. 650 mg)").fill("650 mg");
    await page2.getByPlaceholder("Clinician correction reason (required)").fill("Updated at NRS Hospital");
    await page2.getByRole("button", { name: /^Save$/i }).click();
    await page2.getByText(/Medication updated and corrected in Geniffy/i).waitFor({ timeout: 20_000 });
    console.log("[PASS] CORRECT: Medication updated & synced via Geniffy correct()");

    // CarePassport QR + public context + revocation
    await page2.getByRole("link", { name: /CarePassport/i }).first().click();
    await page2.getByRole("button", { name: /Generate QR Passport/i }).click();
    const docLink = page2.getByRole("link", { name: /Open Doctor View/i });
    await docLink.waitFor();
    const shareHref = await docLink.getAttribute("href");
    assert.ok(shareHref);
    await page2.screenshot({ path: path.join(SCREENSHOT_DIR, "passport-1440.png"), fullPage: true });

    const ctxPublic = await browser.newContext();
    const pagePublic = await ctxPublic.newPage();
    await pagePublic.goto(shareHref, { waitUntil: "networkidle" });
    await pagePublic.getByText("CareSetu — Read-Only Doctor Passport").waitFor();
    await pagePublic.getByText("Aarav Sen").waitFor();

    // Revoke in patient session & verify public view denies access
    await page2.getByRole("button", { name: /Revoke/i }).first().click();
    await pagePublic.reload({ waitUntil: "networkidle" });
    await pagePublic.getByText("CarePassport Access Denied").waitFor();
    await ctxPublic.close();
    console.log("[PASS] CarePassport public read-only view & immediate revocation verified");

    // Privacy & Memory Transparency
    await page2.getByRole("link", { name: /Privacy & Memory/i }).click();
    await page2.getByText(/Space: user_11111111-1111-4111-8111-111111111111/i).waitFor();
    await page2.screenshot({ path: path.join(SCREENSHOT_DIR, "privacy-1440.png"), fullPage: true });
    console.log("[PASS] Privacy & Geniffy Memory Transparency verified");

    await ctx2.close();
    assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join("; ")}`);
    console.log("\nALL PLAYWRIGHT FULL-STACK BROWSER CHECKS PASSED (0 console errors).");
  } finally {
    await browser.close();
  }
}

await runBrowserVerification();
