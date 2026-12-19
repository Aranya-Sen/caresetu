export const SAFETY_DISCLAIMER =
  "Clinical decision-support demonstration only — not a medical diagnosis or prescription approval. Clinician review is required.";

export interface AllergyRecord {
  id: string;
  allergen: string;
  normalizedAllergen: string;
  drugClass: string;
  severity: "mild" | "moderate" | "severe";
  reaction: string;
  reportedHospital: string;
  reportedDate: string;
}

export interface MedicationRecord {
  id: string;
  drugName: string;
  normalizedDrug: string;
  dosage: string;
  status: "active" | "changed" | "discontinued";
  prescribedDate: string;
  hospitalName?: string;
}

export interface LabTestRecord {
  id: string;
  testName: string;
  normalizedTest: string;
  resultSummary: string;
  testDate: string;
  hospitalName: string;
}

export interface AllergyClashAlert {
  type: "allergy_clash";
  proposedDrug: string;
  matchedAllergen: string;
  drugClass: string;
  severity: "mild" | "moderate" | "severe";
  reaction: string;
  reportedHospital: string;
  reportedDate: string;
  message: string;
  disclaimer: string;
}

export interface DuplicateTestAlert {
  type: "duplicate_test";
  proposedTest: string;
  normalizedTest: string;
  previousHospital: string;
  previousDate: string;
  previousResult: string;
  elapsedDays: number;
  windowDays: number;
  message: string;
  disclaimer: string;
}

export interface ContradictionAlert {
  type: "contradiction";
  category: "medication_dosage" | "allergy_severity";
  subject: string;
  records: Array<{
    id: string;
    detail: string;
    hospital: string;
    date: string;
  }>;
  message: string;
  disclaimer: string;
}

const DRUG_CLASS_MAP: Record<string, string> = {
  penicillin: "penicillin",
  "penicillin g": "penicillin",
  "penicillin v": "penicillin",
  amoxicillin: "penicillin",
  ampicillin: "penicillin",
  augmentin: "penicillin",
  "amoxicillin-clavulanate": "penicillin",
  piperacillin: "penicillin",
  sulfa: "sulfonamide",
  sulfonamide: "sulfonamide",
  sulfamethoxazole: "sulfonamide",
  cotrimoxazole: "sulfonamide",
  bactrim: "sulfonamide",
  ibuprofen: "nsaid",
  diclofenac: "nsaid",
  naproxen: "nsaid",
  aspirin: "nsaid",
};

const TEST_ALIAS_MAP: Record<string, string> = {
  cbc: "cbc",
  "complete blood count": "cbc",
  hemogram: "cbc",
  hba1c: "hba1c",
  "glycated hemoglobin": "hba1c",
  lft: "lft",
  "liver function test": "lft",
  creatinine: "creatinine",
  "serum creatinine": "creatinine",
  rft: "creatinine",
  "lipid profile": "lipid_profile",
  lipid: "lipid_profile",
  tsh: "tsh",
};

export function normalizeDrugName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function getDrugClass(name: string): string {
  const norm = normalizeDrugName(name);
  if (DRUG_CLASS_MAP[norm]) {
    return DRUG_CLASS_MAP[norm];
  }
  for (const [key, cls] of Object.entries(DRUG_CLASS_MAP)) {
    if (norm.includes(key)) {
      return cls;
    }
  }
  return norm;
}

export function normalizeTestName(name: string): string {
  const norm = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (TEST_ALIAS_MAP[norm]) {
    return TEST_ALIAS_MAP[norm];
  }
  for (const [alias, canonical] of Object.entries(TEST_ALIAS_MAP)) {
    if (norm.includes(alias)) {
      return canonical;
    }
  }
  return norm;
}

/**
 * Deterministic allergy clash detection against documented patient allergies and drug classes.
 * Note: An empty alert list never implies a prescription is medically safe.
 */
export function checkAllergyClashes(
  proposedDrugs: string[],
  documentedAllergies: AllergyRecord[]
): AllergyClashAlert[] {
  const alerts: AllergyClashAlert[] = [];

  for (const rawDrug of proposedDrugs) {
    const normDrug = normalizeDrugName(rawDrug);
    if (!normDrug) continue;
    const drugClass = getDrugClass(normDrug);

    for (const allergy of documentedAllergies) {
      const allergyNorm = normalizeDrugName(allergy.normalizedAllergen || allergy.allergen);
      const allergyClass = allergy.drugClass || getDrugClass(allergyNorm);

      const directMatch =
        normDrug === allergyNorm ||
        normDrug.includes(allergyNorm) ||
        allergyNorm.includes(normDrug);
      const classMatch = Boolean(drugClass && allergyClass && drugClass === allergyClass);

      if (directMatch || classMatch) {
        alerts.push({
          type: "allergy_clash",
          proposedDrug: rawDrug.trim(),
          matchedAllergen: allergy.allergen,
          drugClass: allergyClass,
          severity: allergy.severity,
          reaction: allergy.reaction,
          reportedHospital: allergy.reportedHospital,
          reportedDate: allergy.reportedDate,
          message: `Potential ${allergy.severity} allergy clash: '${rawDrug.trim()}' belongs to '${allergyClass}' class matching documented '${allergy.allergen}' allergy (${allergy.reaction}) reported at ${allergy.reportedHospital} on ${allergy.reportedDate}.`,
          disclaimer: SAFETY_DISCLAIMER,
        });
      }
    }
  }

  return alerts;
}

/**
 * Deterministic recently-repeated test detection within configurable day window.
 * Flags for clinician review rather than blocking orders.
 */
export function checkDuplicateTests(
  proposedTests: string[],
  previousTests: LabTestRecord[],
  referenceDateIso: string,
  windowDays = 14
): DuplicateTestAlert[] {
  const alerts: DuplicateTestAlert[] = [];
  const refMs = Date.parse(referenceDateIso);
  if (Number.isNaN(refMs)) {
    return alerts;
  }

  for (const rawTest of proposedTests) {
    const normProposed = normalizeTestName(rawTest);
    if (!normProposed) continue;

    for (const prev of previousTests) {
      const prevNorm = prev.normalizedTest || normalizeTestName(prev.testName);
      if (prevNorm !== normProposed) continue;

      const prevMs = Date.parse(prev.testDate);
      if (Number.isNaN(prevMs)) continue;

      const elapsedDays = Math.floor((refMs - prevMs) / (1000 * 60 * 60 * 24));
      if (elapsedDays >= 0 && elapsedDays <= windowDays) {
        alerts.push({
          type: "duplicate_test",
          proposedTest: rawTest.trim(),
          normalizedTest: normProposed,
          previousHospital: prev.hospitalName,
          previousDate: prev.testDate,
          previousResult: prev.resultSummary,
          elapsedDays,
          windowDays,
          message: `Recently repeated test: '${rawTest.trim()}' was already performed ${elapsedDays} day(s) ago on ${prev.testDate} at ${prev.hospitalName}. Review before re-ordering.`,
          disclaimer: SAFETY_DISCLAIMER,
        });
      }
    }
  }

  return alerts;
}

/**
 * Detects conflicting active medication dosages or conflicting allergy severities across hospitals.
 * Surfaces both records instead of silently overwriting.
 */
export function detectContradictions(
  medications: MedicationRecord[],
  allergies: AllergyRecord[]
): ContradictionAlert[] {
  const alerts: ContradictionAlert[] = [];

  const medsByDrug = new Map<string, MedicationRecord[]>();
  for (const med of medications) {
    if (med.status === "discontinued") continue;
    const key = med.normalizedDrug || normalizeDrugName(med.drugName);
    const list = medsByDrug.get(key) ?? [];
    list.push(med);
    medsByDrug.set(key, list);
  }

  for (const [drug, list] of medsByDrug.entries()) {
    const distinctDosages = new Set(list.map((m) => m.dosage.trim().toLowerCase()));
    if (distinctDosages.size > 1) {
      alerts.push({
        type: "contradiction",
        category: "medication_dosage",
        subject: drug,
        records: list.map((m) => ({
          id: m.id,
          detail: `${m.drugName} ${m.dosage} (${m.status})`,
          hospital: m.hospitalName ?? "Recorded hospital",
          date: m.prescribedDate,
        })),
        message: `Conflicting active/changed dosages recorded for '${drug}'. Verify with patient/prescriber.`,
        disclaimer: SAFETY_DISCLAIMER,
      });
    }
  }

  const allergiesByNorm = new Map<string, AllergyRecord[]>();
  for (const a of allergies) {
    const key = a.normalizedAllergen || normalizeDrugName(a.allergen);
    const list = allergiesByNorm.get(key) ?? [];
    list.push(a);
    allergiesByNorm.set(key, list);
  }

  for (const [allergen, list] of allergiesByNorm.entries()) {
    const distinctSeverities = new Set(list.map((a) => a.severity));
    if (distinctSeverities.size > 1) {
      alerts.push({
        type: "contradiction",
        category: "allergy_severity",
        subject: allergen,
        records: list.map((a) => ({
          id: a.id,
          detail: `${a.allergen} (${a.severity}: ${a.reaction})`,
          hospital: a.reportedHospital,
          date: a.reportedDate,
        })),
        message: `Conflicting allergy severity records found for '${allergen}'. Review all sources.`,
        disclaimer: SAFETY_DISCLAIMER,
      });
    }
  }

  return alerts;
}
