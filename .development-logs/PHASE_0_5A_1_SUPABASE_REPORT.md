# CareSetu — Phase 0.5A.1: Supabase PostgreSQL Integration & Verification Report

**Project**: CareSetu (Studio1 Buildathon 2026 — PS-01: Continuity of Care Across Hospitals)  
**Phase**: 0.5A.1 — Supabase PostgreSQL Integration & Final Verification  
**Date**: 2026-12-19  
**Language**: TypeScript exclusively (`strict: true`, `NodeNext` ESM)  
**Phase 0.5B Readiness Verdict**: **READY**

---

## 1. Implementation Summary

CareSetu's backend now persists all structured clinical, consent, access-grant, and audit records in **Supabase PostgreSQL** (via the session pooler on port `5432` with verified TLS) while preserving **Geniffy SDK** (`user_<id>` spaces in [backend/src/services/memory.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/memory.ts)) as the contextual cross-hospital memory layer.

- **Verified TLS Connection Pool**: [backend/src/db/postgres.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/db/postgres.ts) reads `DATABASE_URL` exclusively from env, enforces `ssl: { rejectUnauthorized: true, ca }` using `backend/certs/prod-ca-2021.crt`, provides `withTransaction()`, `runMigrations()`, `checkDatabaseHealth()`, and `closePool()` on `SIGINT`/`SIGTERM`.
- **Health Checks**: `GET /health` (liveness) and `GET /health/ready` (verifies `SELECT 1` against PostgreSQL without exposing credentials or patient data).
- **MCP Workflow**: Phase 0.4 Geniffy MCP remains deferred; local Markdown handoffs in `docs/` are maintained.

---

## 2. Database Schema & Migration Results (9 -> 12 Tables)

### Schema Evolution Mapping
To support normalized multi-hospital clinical continuity, auditability, and least-privilege separation in PostgreSQL, the initial 9-table draft was expanded to **12 tables** across two idempotent migrations ([001_initial_schema.sql](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/db/migrations/001_initial_schema.sql) and [002_enable_rls.sql](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/db/migrations/002_enable_rls.sql)):

| Previous Concept (9-table draft) | New PostgreSQL Table(s) (12 tables) | Purpose |
| :--- | :--- | :--- |
| `patients` | `users` + `patient_profiles` | Separates auth/role (`patient`, `clinician`, `admin`) & `pin_hash` from clinical profile |
| `consent_grants` | `patient_consents` | Per-patient, per-scope (`clinical_read`, `clinical_write`, `emergency_passport`, `full_handoff`) consent |
| `hospital_visits` | `hospital_visits` + `diagnoses` | Separates visit metadata from normalized `diagnoses` (with optional ICD code) |
| `medications` | `medications` + `medication_changes` | Preserves immutable change history (`previous_dosage` -> `new_dosage`, `correction_note`) |
| `allergies` | `allergies` | Documented allergens, normalized drug class, severity, hospital, date |
| `lab_tests` | `medical_tests` | Normalized test codes (`cbc`, `hba1c`, etc.), results, dates, hospital |
| `passport_tokens` | `doctor_access_grants` | SHA-256 hashed time-limited Care Passport tokens (`emergency` / `handoff`) |
| `audit_logs` | `audit_events` | JSONB-backed clinical & privacy audit trail |
| `geniffy_sync_ops` | `geniffy_sync_status` | Idempotent Geniffy sync tracking & cancellation on delete |

---

## 3. Files Changed & Git Diff Summary

- **Created**: `backend/src/db/postgres.ts`, `backend/src/db/migrations/001_initial_schema.sql`, `backend/src/db/migrations/002_enable_rls.sql`, `backend/src/tests/postgres.integration.test.ts`, `backend/certs/prod-ca-2021.crt`, `docs/PHASE_0_5A_1_SUPABASE_REPORT.md`.
- **Modified**: `backend/src/config.ts`, `backend/src/db/seed.ts`, `backend/src/middleware/auth.ts`, `backend/src/services/sync.ts`, `backend/src/routes/{auth,visits,briefing,medications,passport,privacy}.ts`, `backend/src/app.ts`, `backend/src/index.ts`, `backend/src/tests/{backend.unit.test.ts,demo.e2e.test.ts}`, `backend/package.json`, `backend/package-lock.json`, `backend/.env.example`.
- **Removed**: `backend/src/db/database.ts` (SQLite module replaced by `postgres.ts`).
- `git status --short`: Untracked top-level directories/files `?? .gitignore`, `?? AGENTS.md`, `?? backend/`, `?? docs/` (no commits made; `backend/.env` ignored).

---

## 4. Actual Test Commands, Results & Exit Codes

All commands below were executed after the final edit:

| Check | Command | Exit Code | Observed Result |
| :--- | :--- | :---: | :--- |
| **TypeScript Typecheck** | `npm run typecheck` | `0` | **PASSED** — Zero errors under `strict: true` |
| **Production Build** | `npm run build` | `0` | **PASSED** — Compiled `src/` to `dist/` |
| **Safety Shield Unit Tests** | `npm run test:unit` | `0` | **PASSED** — Allergy clash, duplicate test, contradiction checks |
| **Supabase PostgreSQL Integration** | `npm run test:postgres` | `0` | **PASSED** — Live pooler TLS (`prod-ca-2021.crt`), `/health` & `/health/ready`, idempotent migrations, all 12 tables with RLS enabled, idempotent seed, FK & CHECK constraints, auth 401, cross-patient 403, consent revocation 403 -> re-grant 200, Care Passport issue/read/revoke |
| **Seed Idempotency (x2)** | `npm run seed` (twice) | `0` | **PASSED** — `Seeded 2 synthetic patients: DEMO-AARAV-01, DEMO-MEERA-02` on both runs |
| **Geniffy SDK Integration** | `npm run test:memory` | `0` | **PASSED** — `sourceId=a4ffa3dabc234fe28b3f43c2b71895e8`, `memoryId=39096`, cross-process recall, isolation, deletion |
| **Live Buildathon Demo E2E** | `npm run test:demo` | `0` | **PASSED** — SSKM save (`sourceId=9f4feb8513bb42c0b127f757793f03c1`) -> NRS briefing recall -> Amoxicillin clash & 3-day CBC alerts -> med correction (`memoryId=39132`) -> full deletion |
| **Dependency Security Audit** | `npm audit --omit=dev` | `0` | **PASSED** — `found 0 vulnerabilities` |
| **Git Secret Exclusion** | `git check-ignore -v backend/.env backend/.env.example` | `0` | **PASSED** — `backend/.env` ignored by `.gitignore:15:**/.env`; `git diff --cached --name-only` is empty |
| **Final Verification Gate (Post-Rotation)** | `npm run test:gate` | `0` | **PASSED** (36s) — Post-rotation strict TLS connectivity, persistence across two `node dist/index.js` restarts, `anon`/`authenticated` denial (`permission denied for table patient_profiles`), CarePassport SHA-256 hash, consent revocation (`403 consent_revoked`), expiry (`403 passport_expired`), and immediate revocation (`403 passport_revoked`) |

---

## 5. Security & Privacy Verification

- **TLS**: `rejectUnauthorized: true` verified against `backend/certs/prod-ca-2021.crt` (session pooler port `5432`), re-verified after database password rotation.
- **RLS, Role Privileges & Express Authorization**:
  - `002_enable_rls.sql` enables Row Level Security on all 12 tables with zero permissive `anon`/`authenticated` policies. Live verification confirmed both `anon` and `authenticated` roles receive `permission denied for table patient_profiles`.
  - **Backend Role Note**: Live inspection confirmed the backend PostgreSQL role (`postgres`) has `rolbypassrls = true` (`rolsuper = false`). Therefore, Express **does not** rely on RLS for application authorization; patient isolation is enforced in middleware (`createRequireAuth` derives `patientId` from verified JWT `sub`, `requirePatientOwnership` rejects cross-patient access with `403`, and `createRequireConsent` enforces active `patient_consents`).
- **CarePassport Security**: Tokens are 32-byte random values stored as SHA-256 `token_hash` in `doctor_access_grants` (never plaintext), with `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, and runtime checks for expiration, revocation, and active patient consent.
- **Parameterized SQL & Secret Hygiene**: All queries use `$1, $2, ...` placeholders; `DATABASE_URL`, `GENIFFY_API_KEY`, `JWT_SECRET`, and `pin_hash` are never returned by APIs, logged, or tracked/staged in Git.

---

## 6. Geniffy SAVE -> RETURN -> RETRIEVE -> CONTINUE Evidence

Verified live in `npm run test:demo` against Supabase PostgreSQL + Geniffy Cloud:
1. **SAVE (SSKM Hospital)**: Recorded `Paracetamol 500 mg`, `Penicillin` (severe allergy), and `CBC` test -> `geniffySync.status = "synced"`, `sourceId = 9f4feb8513bb42c0b127f757793f03c1`.
2. **RETURN & RETRIEVE (NRS Hospital, fresh session)**: `GET /api/patients/:id/briefing` recalled SSKM penicillin allergy & CBC with `trustLevel: "untrusted_factual_notes"`.
3. **CONTINUE (Safety Shield)**: `POST /api/patients/:id/safety-check` flagged `Amoxicillin 500 mg` against SSKM penicillin allergy and `CBC` as repeated within `3` days.
4. **CORRECT**: `PATCH /api/patients/:id/medications/:medId` updated `Paracetamol` to `650 mg` and synced via `correctMemory()` (`memoryId = 39132`).
5. **FORGET**: `DELETE /api/patients/:id/memory` cancelled pending sync ops, deleted Geniffy space, and purged PostgreSQL clinical rows.

---

## 7. API Inventory for Frontend Integration (Phase 0.5B)

- **Auth**: `Bearer <JWT>` (2h expiry) on `/api/patients/:id/*`. Standard error shape: `{ error: string, message: string, issues?: Array<{ path, message }> }`.
- `GET /health` | `GET /health/ready` — Liveness & PostgreSQL readiness.
- `GET /api/auth/demo-patients` | `POST /api/auth/login` (`{ patientCode, pin }`) | `GET /api/auth/me`.
- `GET /api/patients/:id/visits` | `POST /api/patients/:id/visits` | `POST /api/patients/:id/sync/retry`.
- `GET /api/patients/:id/briefing?reason=...` | `POST /api/patients/:id/safety-check` (`{ proposedMedications, proposedTests, referenceDate?, windowDays? }`).
- `GET /api/patients/:id/medications` | `PATCH /api/patients/:id/medications/:medId` (`{ status?, dosage?, frequency?, correctionNote }`).
- `GET /api/patients/:id/passport` | `POST /api/patients/:id/passport` (`{ mode: "emergency" | "handoff", expiresInMinutes }`) | `DELETE /api/patients/:id/passport/:tokenId` | `GET /api/passport/:token` (public read-only, `Cache-Control: no-store`).
- `GET /api/patients/:id/consent` | `PATCH /api/patients/:id/consent` (`{ scope, isActive }`) | `GET /api/patients/:id/memory` | `DELETE /api/patients/:id/memory`.

---

## 8. Backend Startup Instructions & Remaining Limitations

```powershell
cd backend
npm run seed
npm run dev
```

- **Remaining Limitations**: Phase 0.4 Geniffy MCP remains deferred; `SafetyShield` uses a documented demonstration drug-class/test-alias rule set; database password should be rotated after the Buildathon demo since it was shared in chat.
- **Phase 0.5B Readiness Verdict**: **READY** — Backend APIs, Supabase PostgreSQL persistence, RLS, and Geniffy runtime integration are live-verified.
