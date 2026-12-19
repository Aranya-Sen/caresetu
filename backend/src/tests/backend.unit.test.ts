import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { config, JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER, resolveJwtSecret } from "../config.js";
import { signPatientToken } from "../middleware/auth.js";
import {
  checkAllergyClashes,
  checkDuplicateTests,
  detectContradictions,
} from "../services/safetyShield.js";

function runUnitTests(): void {
  const clashes = checkAllergyClashes(
    ["Amoxicillin 500mg"],
    [
      {
        id: "a1",
        allergen: "Penicillin",
        normalizedAllergen: "penicillin",
        drugClass: "penicillin",
        severity: "severe",
        reaction: "Anaphylaxis",
        reportedHospital: "SSKM Hospital",
        reportedDate: "2026-12-15",
      },
    ]
  );
  assert.equal(clashes.length, 1);
  assert.equal(clashes[0].drugClass, "penicillin");
  assert.equal(clashes[0].reportedHospital, "SSKM Hospital");

  const dupes = checkDuplicateTests(
    ["Complete Blood Count"],
    [
      {
        id: "l1",
        testName: "CBC",
        normalizedTest: "cbc",
        resultSummary: "Normal",
        testDate: "2026-12-15",
        hospitalName: "SSKM Hospital",
      },
    ],
    "2026-12-19",
    14
  );
  assert.equal(dupes.length, 1);
  assert.equal(dupes[0].elapsedDays, 4);

  const contradictions = detectContradictions(
    [
      {
        id: "m1",
        drugName: "Metformin",
        normalizedDrug: "metformin",
        dosage: "500 mg",
        status: "active",
        prescribedDate: "2026-12-01",
        hospitalName: "SSKM Hospital",
      },
      {
        id: "m2",
        drugName: "Metformin",
        normalizedDrug: "metformin",
        dosage: "1000 mg",
        status: "active",
        prescribedDate: "2026-12-10",
        hospitalName: "NRS Hospital",
      },
    ],
    []
  );
  assert.equal(contradictions.length, 1);
  assert.equal(contradictions[0].records.length, 2);

  console.log("[PASS] Safety Shield unit tests (allergy clash, duplicate test, contradiction)");

  // JWT hardening tests
  assert.throws(
    () => resolveJwtSecret({ NODE_ENV: "production", JWT_SECRET: "" }),
    /JWT_SECRET/
  );
  assert.throws(
    () => resolveJwtSecret({ NODE_ENV: "production", JWT_SECRET: "too-short" }),
    /32 characters/
  );
  const validProd = resolveJwtSecret({
    NODE_ENV: "production",
    JWT_SECRET: "a-very-strong-production-secret-at-least-32-chars",
  });
  assert.equal(validProd.length >= 32, true);

  const signed = signPatientToken("p-1", "DEMO-01", "patient");
  const verified = jwt.verify(signed, config.jwtSecret, {
    algorithms: [JWT_ALGORITHM],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  }) as { sub: string };
  assert.equal(verified.sub, "p-1");

  assert.throws(() => jwt.verify(signed, "different-old-secret"));
  const expiredToken = jwt.sign(
    { sub: "p-1", patientCode: "DEMO-01", role: "patient" },
    config.jwtSecret,
    { algorithm: JWT_ALGORITHM, issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: -10 }
  );
  assert.throws(() =>
    jwt.verify(expiredToken, config.jwtSecret, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    })
  );
  const wrongIssuer = jwt.sign(
    { sub: "p-1", patientCode: "DEMO-01", role: "patient" },
    config.jwtSecret,
    { algorithm: JWT_ALGORITHM, issuer: "wrong-issuer", audience: JWT_AUDIENCE }
  );
  assert.throws(() =>
    jwt.verify(wrongIssuer, config.jwtSecret, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    })
  );
  console.log("[PASS] JWT hardening tests (prod fail-closed, HS256/iss/aud, wrong secret, expired)");
}

runUnitTests();
