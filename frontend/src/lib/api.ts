export const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ||
  "http://localhost:5000";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  opts: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const headers = new Headers(opts.headers);
  if (opts.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (opts.token) {
    headers.set("Authorization", `Bearer ${opts.token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...opts,
    headers,
  });

  const text = await res.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};

  if (!res.ok) {
    throw new ApiError(
      res.status,
      String(data.error ?? "request_failed"),
      String(data.message ?? `Request failed with status ${res.status}`)
    );
  }

  return data as T;
}

export interface PatientProfile {
  id: string;
  patientCode: string;
  role?: "patient" | "clinician" | "admin";
  fullName: string;
  preferredLanguage: "en" | "bn";
  dob?: string;
  bloodGroup: string;
  emergencyContact?: string;
  hasLocalPin?: boolean;
  googleLinked?: boolean;
  googleEmail?: string | null;
}

export interface VisitRecord {
  id: string;
  hospitalName: string;
  department: string;
  doctorName: string;
  visitDate: string;
  diagnosis: string;
  clinicalNotes: string;
  geniffySourceId: string | null;
  geniffySyncStatus: "pending" | "synced" | "failed" | "cancelled";
  medications: Array<{
    id: string;
    drug_name: string;
    dosage: string;
    frequency: string;
    status: "active" | "changed" | "discontinued";
    prescribed_date: string;
  }>;
  allergies: Array<{
    id: string;
    allergen: string;
    severity: "mild" | "moderate" | "severe";
    reaction: string;
    reported_hospital: string;
    reported_date: string;
  }>;
  labTests: Array<{
    id: string;
    test_name: string;
    result_summary: string;
    test_date: string;
    hospital_name: string;
  }>;
}

export interface BriefingResponse {
  cue: string;
  timing?: {
    geniffyRecallMs: number;
    totalBriefingMs: number;
  };
  thirtySecondSummary: {
    allergiesCount: number;
    activeMedicationsCount: number;
    recentTestsCount: number;
    visitsCount: number;
    headline: string;
  };
  confirmedStructuredRecords: {
    allergies: Array<{
      id: string;
      allergen: string;
      severity: "mild" | "moderate" | "severe";
      reaction: string;
      reportedHospital: string;
      reportedDate: string;
    }>;
    activeMedications: Array<{
      id: string;
      drugName: string;
      dosage: string;
      status: string;
      prescribedDate: string;
      hospitalName: string;
    }>;
    recentLabTests: Array<{
      id: string;
      testName: string;
      resultSummary: string;
      testDate: string;
      hospitalName: string;
    }>;
    recentVisits: Array<{
      id: string;
      hospitalName: string;
      department: string;
      visitDate: string;
      diagnosis: string;
      geniffySyncStatus: string;
    }>;
  };
  recalledGeniffyNotes: {
    available: boolean;
    isEmpty: boolean;
    notes: string;
    trustLevel: "untrusted_factual_notes";
    error: string | null;
  };
  contradictions: Array<{
    type: string;
    subject: string;
    message: string;
    records: Array<{ id: string; detail: string; hospital: string; date: string }>;
  }>;
  disclaimer: string;
}

export interface SafetyCheckResponse {
  referenceDate: string;
  allergyClashAlerts: Array<{
    proposedDrug: string;
    matchedAllergen: string;
    drugClass: string;
    severity: "mild" | "moderate" | "severe";
    reaction: string;
    reportedHospital: string;
    reportedDate: string;
    message: string;
    disclaimer: string;
  }>;
  duplicateTestAlerts: Array<{
    proposedTest: string;
    previousHospital: string;
    previousDate: string;
    previousResult: string;
    elapsedDays: number;
    windowDays: number;
    message: string;
    disclaimer: string;
  }>;
  contradictions: BriefingResponse["contradictions"];
  disclaimer: string;
}

export const api = {
  getDemoPatients: () =>
    request<{ patients: PatientProfile[] }>("/api/auth/demo-patients"),

  login: (patientCode: string, pin: string) =>
    request<{ token: string; patient: PatientProfile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ patientCode, pin }),
    }),

  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    preferredLanguage: "en" | "bn";
    acceptTerms: true;
  }) =>
    request<{ token: string; patient: PatientProfile }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getMe: (token: string) =>
    request<{ patient: PatientProfile }>("/api/auth/me", { token }),

  getGoogleStatus: () =>
    request<{ configured: boolean }>("/api/auth/google/status"),

  exchangeGoogleCode: (exchange: string) =>
    request<{ token: string; patient: PatientProfile }>("/api/auth/google/exchange", {
      method: "POST",
      body: JSON.stringify({ exchange }),
    }),

  linkGoogleWithPin: (linkToken: string, patientCode: string, pin: string) =>
    request<{ token: string; patient: PatientProfile }>("/api/auth/google/link-pin", {
      method: "POST",
      body: JSON.stringify({ linkToken, patientCode, pin }),
    }),

  startGoogleLink: (token: string) =>
    request<{ authUrl: string }>("/api/auth/google/link/start", {
      method: "POST",
      token,
    }),

  unlinkGoogle: (token: string) =>
    request<{ unlinked: boolean }>("/api/auth/google/link", {
      method: "DELETE",
      token,
    }),

  getVisits: (patientId: string, token: string) =>
    request<{ visits: VisitRecord[] }>(`/api/patients/${patientId}/visits`, { token }),

  createVisit: (
    patientId: string,
    token: string,
    payload: {
      hospitalName: string;
      department: string;
      doctorName?: string;
      visitDate: string;
      diagnosis: string;
      clinicalNotes?: string;
      medications: Array<{ drugName: string; dosage: string; frequency: string }>;
      allergies: Array<{ allergen: string; severity: "mild" | "moderate" | "severe"; reaction: string }>;
      labTests: Array<{ testName: string; resultSummary: string; testDate?: string }>;
    }
  ) =>
    request<{
      visitId: string;
      geniffySync: { status: string; sourceId: string | null; error: string | null };
      safetyAlerts: { allergyClashes: unknown[]; duplicateTests: unknown[] };
    }>(`/api/patients/${patientId}/visits`, {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    }),

  retrySync: (patientId: string, token: string) =>
    request<{ retried: number }>(`/api/patients/${patientId}/sync/retry`, {
      method: "POST",
      token,
    }),

  getBriefing: (patientId: string, token: string, reason: string) =>
    request<BriefingResponse>(
      `/api/patients/${patientId}/briefing?reason=${encodeURIComponent(reason)}`,
      { token }
    ),

  runSafetyCheck: (
    patientId: string,
    token: string,
    payload: { proposedMedications: string[]; proposedTests: string[]; referenceDate?: string }
  ) =>
    request<SafetyCheckResponse>(`/api/patients/${patientId}/safety-check`, {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    }),

  getMedications: (patientId: string, token: string) =>
    request<{
      medications: Array<{
        id: string;
        drug_name: string;
        dosage: string;
        frequency: string;
        status: "active" | "changed" | "discontinued";
        prescribed_date: string;
        ended_date: string | null;
        hospital_name: string;
        geniffy_sync_status: string;
        geniffy_memory_id: number | null;
      }>;
    }>(`/api/patients/${patientId}/medications`, { token }),

  updateMedication: (
    patientId: string,
    medId: string,
    token: string,
    payload: {
      status?: "active" | "changed" | "discontinued";
      dosage?: string;
      frequency?: string;
      correctionNote: string;
    }
  ) =>
    request<{
      geniffySync: { status: string; memoryId: number | null; error: string | null };
    }>(`/api/patients/${patientId}/medications/${medId}`, {
      method: "PATCH",
      token,
      body: JSON.stringify(payload),
    }),

  listPassports: (patientId: string, token: string) =>
    request<{
      tokens: Array<{
        id: string;
        mode: "emergency" | "handoff";
        expiresAt: string;
        revoked: boolean;
        createdAt: string;
      }>;
    }>(`/api/patients/${patientId}/passport`, { token }),

  createPassport: (
    patientId: string,
    token: string,
    payload: { mode: "emergency" | "handoff"; expiresInMinutes: number }
  ) =>
    request<{
      tokenId: string;
      token: string;
      mode: "emergency" | "handoff";
      expiresAt: string;
      qrPayload: string;
    }>(`/api/patients/${patientId}/passport`, {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    }),

  revokePassport: (patientId: string, tokenId: string, token: string) =>
    request<{ revoked: boolean }>(`/api/patients/${patientId}/passport/${tokenId}`, {
      method: "DELETE",
      token,
    }),

  getPublicPassport: (rawToken: string) =>
    request<{
      mode: "emergency" | "handoff";
      expiresAt: string;
      patient: { fullName: string; bloodGroup: string; emergencyContact: string };
      allergies: Array<{
        allergen: string;
        severity: string;
        reaction: string;
        reportedHospital: string;
        reportedDate: string;
      }>;
      activeMedications: Array<{
        drugName: string;
        dosage: string;
        frequency: string;
        status: string;
        prescribedDate: string;
      }>;
      visits: Array<{
        hospitalName: string;
        department: string;
        visitDate: string;
        diagnosis: string;
      }>;
      labTests: Array<{
        testName: string;
        resultSummary: string;
        testDate: string;
        hospitalName: string;
      }>;
      disclaimer: string;
    }>(`/api/passport/${encodeURIComponent(rawToken)}`),

  getConsents: (patientId: string, token: string) =>
    request<{
      consents: Array<{
        id: string;
        scope: "clinical_read" | "clinical_write" | "emergency_passport" | "full_handoff";
        isActive: boolean;
      }>;
    }>(`/api/patients/${patientId}/consent`, { token }),

  updateConsent: (
    patientId: string,
    token: string,
    payload: {
      scope: "clinical_read" | "clinical_write" | "emergency_passport" | "full_handoff";
      isActive: boolean;
    }
  ) =>
    request<{ consents: Array<{ id: string; scope: string; isActive: boolean }> }>(
      `/api/patients/${patientId}/consent`,
      {
        method: "PATCH",
        token,
        body: JSON.stringify(payload),
      }
    ),

  getMemoryTransparency: (patientId: string, token: string) =>
    request<{
      geniffySpace: string;
      geniffyContext: {
        available: boolean;
        notes: string;
        isEmpty: boolean;
        trustLevel: string;
        error: string | null;
      };
      learnedMemories: Array<{ id: number; text: string; status: string }>;
      syncOps: Array<{
        id: string;
        opType: string;
        status: string;
        lastError: string | null;
        updatedAt: string;
      }>;
      auditLogs: Array<{ id: string; actor: string; action: string; createdAt: string }>;
    }>(`/api/patients/${patientId}/memory`, { token }),

  deleteMemory: (patientId: string, token: string) =>
    request<{ deleted: boolean; partialDeletion: boolean; message?: string }>(
      `/api/patients/${patientId}/memory`,
      { method: "DELETE", token }
    ),

  extractTranscript: (patientId: string, token: string, transcript: string) =>
    request<{
      source: string;
      requiresConfirmation: boolean;
      confirmed: boolean;
      model: string;
      draft: ExtractedVisitDraft;
    }>(`/api/patients/${patientId}/extract-transcript`, {
      method: "POST",
      token,
      body: JSON.stringify({ transcript }),
    }),

  extractPrescription: async (
    patientId: string,
    token: string,
    file: File
  ): Promise<{
    source: string;
    requiresConfirmation: boolean;
    confirmed: boolean;
    detectedMime: string;
    model: string;
    draft: ExtractedVisitDraft;
  }> => {
    const form = new FormData();
    form.append("image", file);
    const res = await fetch(`${API_BASE_URL}/api/patients/${patientId}/extract-prescription`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const text = await res.text();
    const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    if (!res.ok) {
      throw new ApiError(
        res.status,
        String(data.error ?? "extraction_failed"),
        String(data.message ?? `Extraction failed with status ${res.status}`)
      );
    }
    return data as {
      source: string;
      requiresConfirmation: boolean;
      confirmed: boolean;
      detectedMime: string;
      model: string;
      draft: ExtractedVisitDraft;
    };
  },
};

export interface ExtractedVisitDraft {
  hospitalName: string | null;
  visitDate: string | null;
  department: string | null;
  doctorName: string | null;
  reasonForConsultation: string | null;
  diagnosis: string | null;
  clinicalNotes: string | null;
  medications: Array<{
    drugName: string;
    dosage: string | null;
    frequency: string | null;
    duration: string | null;
  }>;
  allergies: Array<{
    allergen: string;
    severity: "mild" | "moderate" | "severe" | null;
    reaction: string | null;
  }>;
  labTests: Array<{
    testName: string;
    resultSummary: string | null;
    testDate: string | null;
  }>;
  warnings: string[];
  uncertainFields: string[];
}
