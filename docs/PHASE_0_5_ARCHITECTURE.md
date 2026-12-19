# CareSetu — Phase 0.5: Product Architecture & Implementation Roadmap

**Project**: CareSetu (Studio1 Buildathon 2026 — PS-01: Continuity of Care Across Hospitals)  
**Language**: TypeScript exclusively (`backend/` + `frontend/`)  
**Target Submission**: Today, 11:30 PM IST  
**Data Policy**: 100% synthetic/fictional patient data only; AI outputs are decision-support only (`trustLevel: "untrusted_factual_notes"`), never verified medical facts.

---

## 1. System Architecture

CareSetu bridges fragmented hospital visits using a **dual-layer architecture**:
1. **Structured Relational Store (SQLite via TypeScript)**: Stores deterministic clinical records (visits, medications, allergies, lab tests, consent grants, Care Passport tokens, and audit logs) for exact date-window checks, allergy clash rules, and ownership/consent enforcement.
2. **Geniffy Persistent Memory Layer (`backend/src/services/memory.ts`)**: Maintains one isolated Geniffy memory space per patient (`user_<id>`, identity-bound via `setPerson()`), enabling semantic cross-hospital `briefing()`, `contextFull()`, `memories.correct()`, and patient-controlled `forgetSpace()`.

```text
+-------------------------------------------------------------------------+
|                    Frontend: React + Vite + TypeScript                  |
|  [English / বাংলা Toggle]  [Patient Portal]  [Clinician Handoff View]   |
|  [Care Passport QR]  [Safety Shield]  [Memory Transparency & Forget]    |
+------------------------------------+------------------------------------+
                                     | REST JSON + JWT / Passport Token
                                     v
+-------------------------------------------------------------------------+
|                Backend: Node.js 22 + Express 5 + TypeScript             |
|                                                                         |
|  +-----------------------+   +---------------------------------------+  |
|  | Auth & Consent Guard  |   | Safety Shield (Deterministic Engine)  |  |
|  | - Patient JWT         |   | - Allergy & drug-class clash detector |  |
|  | - Scoped QR Passport  |   | - Duplicate test window (14/30d)      |  |
|  | - Consent verification|   | - Contradiction flagger               |  |
|  +-----------+-----------+   +-------------------+-------------------+  |
|              |                                   |                      |
|              v                                   v                      |
|  +-----------------------+   +---------------------------------------+  |
|  | SQLite Clinical Store |   | Centralized Geniffy Service           |  |
|  | (better-sqlite3)      |   | backend/src/services/memory.ts        |  |
|  | - Visits, Meds, Labs  |   | - space_for("user_<id>")              |  |
|  | - Allergies, Consents |   | - remember / recall / context         |  |
|  | - Passport Tokens     |   | - correctMemory / forget              |  |
|  +-----------------------+   +-------------------+-------------------+  |
+--------------------------------------------------|----------------------+
                                                   | HTTPS (GENIFFY_API_KEY)
                                                   v
                                    +-----------------------------+
                                    |     Geniffy Cloud API       |
                                    |  Isolated user_<id> spaces  |
                                    +-----------------------------+
```

### Clinical Safety & Trust Boundaries
- **Untrusted Notes**: All Geniffy `briefing()` and `contextFull()` outputs carry `trustLevel: "untrusted_factual_notes"`. They are rendered in the UI with explicit source/hospital/date attribution and a non-dismissible clinical verification notice.
- **Deterministic Safety Shield**: Allergy clashes (including drug-class cross-reactivity such as Penicillin -> Amoxicillin/Ampicillin) and repeated test alerts are computed deterministically from structured records *and* cross-checked against recalled Geniffy notes, surfacing flags for clinician review rather than making autonomous decisions.
- **Contradiction Detection**: When two hospitals record conflicting dosages or allergy statuses, CareSetu flags both records side-by-side with hospital + date instead of silently overwriting.

---

## 2. Technology Stack

| Layer | Technology | Rationale (Demo-Ready by 11:30 PM) |
| :--- | :--- | :--- |
| **Backend Runtime** | Node.js `v22.18.0` + Express `^5.3.0` | Already configured and verified in Phase 0.3 |
| **Language** | TypeScript (`strict: true`, `NodeNext` ESM) | Exclusively TypeScript across backend and frontend |
| **Memory Layer** | `geniffy` SDK (`^0.9.0`) | Isolated `user_<id>` spaces via `backend/src/services/memory.ts` |
| **Database** | `better-sqlite3` + `@types/better-sqlite3` | Zero-ops embedded SQL, deterministic transactions, instant local demo |
| **Validation & Auth** | `zod`, `jsonwebtoken`, `bcryptjs` | Strict runtime schema validation and stateless patient/passport tokens |
| **Frontend** | React 19 + Vite + TypeScript + Tailwind CSS | Fast build, clean clinical UI, responsive on mobile & desktop |
| **QR & Icons** | `qrcode.react`, `lucide-react` | Scannable Care Passport QR codes and crisp medical iconography |
| **i18n** | Typed `en.ts` / `bn.ts` dictionaries | Zero-latency English <-> Bengali (`বাংলা`) UI & clinical label switching |

---

## 3. Database Schema (SQLite — TypeScript Typed)

1. **`patients`**: `id` (PK, mapped to `user_<id>`), `full_name`, `preferred_language` (`'en' | 'bn'`), `dob`, `blood_group`, `emergency_contact`, `pin_hash`, `created_at`.
2. **`consent_grants`**: `id` (PK), `patient_id` (FK), `scope` (`'full_handoff' | 'emergency_only' | 'hospital_write'`), `granted_to_hospital`, `is_active`, `granted_at`, `revoked_at`.
3. **`hospital_visits`**: `id` (PK), `patient_id` (FK), `hospital_name`, `doctor_name`, `department`, `visit_date`, `diagnosis`, `clinical_notes`, `geniffy_source_id`, `created_at`.
4. **`medications`**: `id` (PK), `patient_id` (FK), `visit_id` (FK), `drug_name`, `dosage`, `frequency`, `status` (`'active' | 'changed' | 'discontinued'`), `prescribed_date`, `ended_date`, `geniffy_memory_id`, `correction_note`.
5. **`allergies`**: `id` (PK), `patient_id` (FK), `allergen`, `drug_class`, `severity` (`'mild' | 'moderate' | 'severe'`), `reaction`, `reported_hospital`, `reported_date`, `geniffy_source_id`.
6. **`lab_tests`**: `id` (PK), `patient_id` (FK), `visit_id` (FK), `test_name`, `test_code` (normalized e.g. `CBC`, `HBA1C`, `LFT`, `CREATININE`), `result_summary`, `test_date`, `hospital_name`.
7. **`passport_tokens`**: `id` (PK), `patient_id` (FK), `token_hash`, `mode` (`'emergency' | 'handoff'`), `expires_at`, `revoked`, `created_at`.
8. **`audit_logs`**: `id` (PK), `patient_id` (FK), `actor`, `action` (`'VISIT_ADDED' | 'BRIEFING_GENERATED' | 'MED_CORRECTED' | 'PASSPORT_ISSUED' | 'MEMORY_DELETED'`), `details_json`, `created_at`.

---

## 4. API Endpoints (`backend/src/routes/`)

| Group | Method & Path | Purpose |
| :--- | :--- | :--- |
| **Health** | `GET /health` | Existing service healthcheck |
| **Auth & Demo** | `POST /api/auth/login` | Patient login (fictional demo patient switcher + PIN) |
| | `POST /api/demo/seed` | Seeds synthetic multi-hospital patient journey (e.g., SSKM -> Apollo -> NRS) into SQLite + Geniffy |
| **Visits & Capture** | `GET /api/patients/:id/visits` | Longitudinal hospital visit timeline |
| | `POST /api/patients/:id/visits` | Record structured visit (diagnosis, meds, allergies, tests) -> SQLite + Geniffy `remember()` |
| **30s Briefing & Safety** | `GET /api/patients/:id/briefing` | Calls Geniffy `recall()` + `context()` -> returns 30-second clinical handoff, evidence links, allergy clash alerts, duplicate test alerts, and contradictions |
| | `POST /api/patients/:id/safety-check` | Pre-prescription check: evaluates proposed drug/test against active allergies & recent labs |
| **Medications** | `GET /api/patients/:id/medications` | Medication timeline (`active`, `changed`, `discontinued`) |
| | `PATCH /api/patients/:id/medications/:medId` | Correct dosage/status in SQLite + `correctMemory()` in Geniffy |
| **Care Passport** | `POST /api/patients/:id/passport` | Issue time-limited QR token (`emergency` or `handoff` scope) |
| | `GET /api/passport/:token` | Public read-only clinician view for valid, unrevoked QR token |
| | `DELETE /api/patients/:id/passport/:tokenId` | Patient revokes an active QR passport |
| **Consent & Memory** | `GET /api/patients/:id/memory` | Visible memory inspection (Geniffy briefing + context + source attributions + audit log) |
| | `PATCH /api/patients/:id/consent` | Grant/revoke hospital sharing consent |
| | `DELETE /api/patients/:id/memory` | Patient-controlled deletion (`forget(userId)` + SQLite clinical purge) |
| **Stretch (P2)** | `POST /api/patients/:id/extract-prescription` | Extract structured draft from prescription photo (requires explicit user confirmation before save) |

---

## 5. Frontend Pages & Components (`frontend/src/`)

1. **Landing / Demo Role Switcher (`/`)**:
   - Instant English / বাংলা (`EN | বাংলা`) toggle in top bar.
   - Quick-enter buttons for synthetic demo patients (e.g., *Aarav Sen — Multi-hospital Cardiac/Diabetes Case* and *Meera Das — Allergy & Duplicate Lab Case*).
2. **30-Second Clinician Handoff (`/handoff`)**:
   - **Emergency Banner**: Severe allergies & active critical medications at the top.
   - **Safety Shield Panel**: Evidence-backed allergy clash alerts, recently repeated test warnings (e.g., *"CBC performed 6 days ago at SSKM Hospital"*), and cross-hospital contradiction flags.
   - **30-Second Summary**: Structured Geniffy briefing with hospital/date/source pills and `untrusted_factual_notes` verification notice.
   - **Pre-Prescription Check**: Clinician types a proposed drug or lab test to test live clash/duplicate detection.
3. **Longitudinal Timeline & Meds (`/timeline`)**:
   - Chronological cross-hospital visit cards + Medication Timeline (`Active`, `Changed`, `Discontinued`) with inline **Correct Dosage/Status** modal backed by Geniffy `correctMemory()`.
4. **Add Hospital Visit (`/visits/new`)**:
   - Structured form (hospital, date, diagnosis, medicines, allergies, lab tests) + optional Stretch P2 prescription photo upload / Bengali voice capture with mandatory confirmation step.
5. **Care Passport (`/passport`)**:
   - Generate time-limited QR code (`15 min`, `1 hr`, `24 hr`), toggle `Emergency Only` vs `Full Handoff`, preview scanned clinician view (`/passport/:token`), and 1-click revoke.
6. **Memory Transparency & Consent (`/privacy`)**:
   - Inspect exactly what Geniffy remembers (`briefing` + `contextFull`), toggle hospital consent, view audit trail, and **Delete All My Memory** (`forgetSpace`).

---

## 6. Prioritized Implementation Roadmap (Target: 11:30 PM Tonight)

| Phase | Priority | Scope | Est. Time |
| :--- | :--- | :--- | :--- |
| **0.5A — Core Backend & DB** | **P0** | Add `better-sqlite3`, `zod`, `jsonwebtoken`; create schema, synthetic seed script, `SafetyShield` service, and visit/briefing/med-correction/passport/memory routes. | ~2.0 hrs |
| **0.5B — Frontend Shell & i18n** | **P0** | Scaffold `frontend/` (Vite + React + TS + Tailwind), API client, `en.ts`/`bn.ts` bilingual toggle, and layout navigation. | ~1.5 hrs |
| **0.5C — Handoff, Timeline & Safety UI** | **P0** | Build 30-second Clinician Handoff, Safety Shield alerts, Longitudinal Timeline, Medication Correction, and Add Visit form. | ~2.5 hrs |
| **0.5D — Care Passport & Privacy UI** | **P0/P1** | Build QR Care Passport (`/passport`, `/passport/:token`), Memory Transparency dashboard, Consent toggles, and `forgetSpace` deletion. | ~1.5 hrs |
| **0.5E — Stretch Features (If Time Permits)** | **P2** | Prescription photo extraction draft-and-confirm flow and/or Bengali Web Speech API visit dictation. | ~1.0 hr (optional) |
| **0.5F — End-to-End Verification & Demo Prep** | **P0** | Run `typecheck`, `build`, `test:memory`, end-to-end API/UI walkthrough with synthetic data, and prepare Buildathon submission README/evidence. | ~1.5 hrs |
