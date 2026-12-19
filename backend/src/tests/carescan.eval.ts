import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { extractFromImage } from "../services/clinicalExtraction.js";

const ASSETS_DIR = path.resolve(process.cwd(), "..", "docs", "demo-assets");

async function runCareScanEval(): Promise<void> {
  const samples = [
    {
      file: "sskm-synthetic-prescription.png",
      label: "1. Clean Printed Prescription",
      expectDiagnosis: true,
    },
    {
      file: "handwritten-legible-prescription.png",
      label: "2. Legible Handwritten Prescription",
      expectDiagnosis: true,
    },
    {
      file: "handwritten-difficult-prescription.png",
      label: "3. Moderately Difficult / Smudged Handwritten",
      expectDiagnosis: true,
    },
    {
      file: "cbc-synthetic-lab-report.png",
      label: "4. Synthetic CBC Lab Report (No Diagnosis)",
      expectDiagnosis: false,
    },
  ];

  console.log("=== CareSetu Phase 0.5D.1 Live CareScan Evaluation (gemini-3.5-flash-lite) ===");

  for (const s of samples) {
    const buf = fs.readFileSync(path.join(ASSETS_DIR, s.file));
    const t0 = Date.now();
    const res = await extractFromImage(buf);
    const ms = Date.now() - t0;

    console.log(`\n--- ${s.label} (${s.file}, ${ms} ms) ---`);
    console.log(JSON.stringify(res.draft, null, 2));

    if (!s.expectDiagnosis && res.draft.diagnosis) {
      console.warn(`[WARN] Lab report inferred diagnosis: ${res.draft.diagnosis}`);
    }

    await new Promise((r) => setTimeout(r, 2500));
  }
}

await runCareScanEval();
