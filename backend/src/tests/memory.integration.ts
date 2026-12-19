import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  context,
  correctMemory,
  forget,
  recall,
  remember,
  space_for,
  type RecalledMemory,
} from "../services/memory.js";

const MARKER_CHILD_RECALL = "--child-recall";

async function runChildRecall(userId: string, cue: string): Promise<void> {
  const result = await recall(userId, cue);
  process.stdout.write(JSON.stringify(result));
}

function invokeSeparateProcessRecall(
  userId: string,
  cue: string
): RecalledMemory {
  const scriptPath = fileURLToPath(import.meta.url);
  const child = spawnSync(
    process.execPath,
    ["--import", "tsx", scriptPath, MARKER_CHILD_RECALL, userId, cue],
    {
      encoding: "utf8",
      env: process.env,
    }
  );

  if (child.status !== 0) {
    throw new Error(
      `Separate process recall failed (exit=${child.status}): ${child.stderr || child.stdout}`
    );
  }

  return JSON.parse(child.stdout) as RecalledMemory;
}

async function runIntegrationTest(): Promise<void> {
  const suffix = Date.now();
  const patientId = `fictional_patient_a_${suffix}`;
  const otherPatientId = `fictional_patient_b_${suffix}`;
  const clinicalNote =
    "Aarav Sen visited SSKM Hospital outpatient department. " +
    "Aarav Sen has a reported severe penicillin allergy. " +
    "Aarav Sen completed a CBC (Complete Blood Count) test.";
  const cue = "SSKM penicillin allergy CBC";

  console.log("=== CareSetu Phase 0.3 Geniffy Live Integration Test ===");
  console.log(`Primary synthetic space : ${patientId}`);
  console.log(`Isolated synthetic space: ${otherPatientId}`);

  try {
    // 1. SAVE + 2. WAIT
    console.log("\n[1/7] SAVE & [2/7] WAIT: Storing synthetic clinical note...");
    await space_for(patientId).setPerson("Aarav Sen");
    const saved = await remember(patientId, clinicalNote);
    assert.equal(saved.status, "learned", "Expected source status to be learned");
    console.log(
      `  -> Stored sourceId=${saved.sourceId}, status=${saved.status}, facts=${saved.facts ?? "n/a"}`
    );

    // 3. RETURN (separate OS process) + 4. RETRIEVE (briefing)
    console.log(
      "\n[3/7] RETURN & [4/7] RETRIEVE: Spawning separate process to recall memory..."
    );
    const recalledVisitAndLab = invokeSeparateProcessRecall(
      patientId,
      "SSKM hospital visit and CBC test"
    );
    const recalledAllergy = invokeSeparateProcessRecall(
      patientId,
      "penicillin allergy"
    );
    assert.equal(
      recalledVisitAndLab.trustLevel,
      "untrusted_factual_notes",
      "Recalled memory must be tagged as untrusted_factual_notes"
    );
    assert.equal(
      recalledAllergy.trustLevel,
      "untrusted_factual_notes",
      "Recalled memory must be tagged as untrusted_factual_notes"
    );
    assert.equal(recalledVisitAndLab.isEmpty, false, "Visit/lab briefing should not be empty");
    assert.equal(recalledAllergy.isEmpty, false, "Allergy briefing should not be empty");

    // 5. VERIFY
    console.log("\n[5/7] VERIFY: Checking retrieved facts...");
    const combinedBriefing = `${recalledVisitAndLab.notes}\n${recalledAllergy.notes}`;
    console.log("  -> Briefing output:\n" + combinedBriefing.split("\n").map((l) => `     ${l}`).join("\n"));
    const lowerNotes = combinedBriefing.toLowerCase();
    assert.ok(lowerNotes.includes("sskm"), "Expected SSKM in recalled briefing");
    assert.ok(
      lowerNotes.includes("penicillin"),
      "Expected penicillin allergy in recalled briefing"
    );
    assert.ok(lowerNotes.includes("cbc"), "Expected CBC test in recalled briefing");
    console.log("  -> Verified SSKM, penicillin allergy, and CBC in separate-process briefing.");

    // Also verify context() helper works on the same space
    const ctx = await context(patientId, "What allergies does the patient have?");
    assert.equal(ctx.trustLevel, "untrusted_factual_notes");
    assert.ok(
      ctx.notes.toLowerCase().includes("penicillin"),
      "Expected penicillin in context() output"
    );
    console.log("  -> Verified context() returned penicillin allergy.");

    // 5b. CORRECT: Update an existing memory and verify the correction is recalled
    console.log("\n[5b/7] CORRECT: Updating allergy memory and verifying recall...");
    const page = await space_for(patientId).memories.list({ limit: 20 });
    const allergyMem = page.memories.find((m) =>
      m.text.toLowerCase().includes("penicillin")
    );
    assert.ok(allergyMem, "Expected to find penicillin allergy memory to correct");
    const corrected = await correctMemory(
      patientId,
      allergyMem.id,
      "Aarav Sen has a reported severe penicillin and sulfa allergy."
    );
    assert.equal(corrected.corrected, true, "Expected corrected=true");
    assert.equal(corrected.status, "learned", "Expected corrected source to be learned");

    const recalledAfterCorrect = invokeSeparateProcessRecall(
      patientId,
      "penicillin sulfa allergy"
    );
    assert.ok(
      recalledAfterCorrect.notes.toLowerCase().includes("sulfa"),
      "Expected corrected sulfa allergy in recalled briefing"
    );
    console.log(
      `  -> Verified memory correction (memoryId=${allergyMem.id}) recalled sulfa allergy.`
    );

    // 6. ISOLATE
    console.log("\n[6/7] ISOLATE: Verifying another patient space cannot read the note...");
    const isolatedRecall = await recall(otherPatientId, cue);
    const isolatedLower = isolatedRecall.notes.toLowerCase();
    assert.ok(
      isolatedRecall.isEmpty ||
        (!isolatedLower.includes("sskm") &&
          !isolatedLower.includes("penicillin") &&
          !isolatedLower.includes("cbc")),
      "Isolated patient space must not contain primary patient's facts"
    );
    console.log(
      `  -> Verified isolation (otherPatient isEmpty=${isolatedRecall.isEmpty}).`
    );

    // 7. FORGET
    console.log("\n[7/7] FORGET: Deleting temporary test spaces and verifying cleanup...");
    await forget(patientId);
    await forget(otherPatientId);

    const afterForget = await recall(patientId, cue);
    const afterForgetLower = afterForget.notes.toLowerCase();
    assert.ok(
      afterForget.isEmpty ||
        (!afterForgetLower.includes("sskm") &&
          !afterForgetLower.includes("penicillin") &&
          !afterForgetLower.includes("cbc")),
      "Recalled memory should be empty/cleared after forget()"
    );
    console.log(
      `  -> Verified deletion (afterForget isEmpty=${afterForget.isEmpty}).`
    );

    console.log("\nALL LIVE GENIFFY INTEGRATION CHECKS PASSED.");
  } finally {
    // Best-effort cleanup in case an assertion failed mid-test
    await Promise.allSettled([forget(patientId), forget(otherPatientId)]);
  }
}

const args = process.argv.slice(2);
if (args[0] === MARKER_CHILD_RECALL) {
  const [, userId, cue] = args;
  if (!userId || !cue) {
    console.error("Usage: --child-recall <userId> <cue>");
    process.exit(1);
  }
  await runChildRecall(userId, cue);
} else {
  await runIntegrationTest();
}
