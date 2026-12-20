# CareSetu — Phase 0.5A: Core Backend Implementation Report

**Project**: CareSetu (Studio1 Buildathon 2026 — PS-01: Continuity of Care Across Hospitals)  
**Phase**: 0.5A — Core Backend Implementation  
**Date**: 2026-12-19  
**Language**: TypeScript exclusively (`strict: true`, `NodeNext` ESM)  
**Status**: **PASSED** (All unit, live Geniffy, and Buildathon E2E checks passed; 0 audit vulnerabilities)

---

## 1. Architecture & Implementation Summary

CareSetu's backend combines a deterministic **SQLite (`better-sqlite3`)** clinical store with **Geniffy (`geniffy@^0.9.0`)** per-patient memory spaces (`user_<id>` via [backend/src/services/memory.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/memory.ts)):

- **Security & Auth**: `helmet`, restricted `cors` (`CORS_ORIGIN`), `express-rate-limit` (120 req/min on `/api`), `bcryptjs` PIN hashing, expiring JWTs (`2h`), strict patient ownership (`req.params.id === req.auth.patientId`), and per-scope consent enforcement (`clinical_read`, `clinical_write`, `emergency_passport`, `full_handoff`).
- **Retry-Safe Geniffy Sync**: [backend/src/services/sync.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/sync.ts) uses `idempotency_key` in `geniffy_sync_ops`, calls `setPerson()` before `remember()`, tracks `pending`/`synced`/`failed`/`cancelled`, and cancels pending ops on deletion so deleted memories are never recreated.
- **Deterministic Safety Shield**: [backend/src/services/safetyShield.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/safetyShield.ts) normalizes drugs/classes (e.g., Penicillin -> Amoxicillin/Ampicillin) and lab test aliases (e.g., `Complete Blood Count` -> `cbc`), checks configurable duplicate-test windows (`14` days default), and flags cross-hospital dosage/allergy contradictions without auto-overwriting. All alerts carry `SAFETY_DISCLAIMER`.
- **Living Medication Memory**: `PATCH /api/patients/:id/medications/:medId` preserves `previous_dosage`, locates the real Geniffy `memoryId` via `findMemoryId()` (never guessing), and calls `correctMemory()`.
- **Care Passport**: Cryptographically random 32-byte tokens stored as SHA-256 hashes, supporting `emergency` and `handoff` scopes, expiration, immediate revocation, consent checks on every read, `Cache-Control: no-store`, and `Referrer-Policy: no-referrer`.

---

## 2. Files Created & Modified

### Created
- [backend/src/config.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/config.ts) — Runtime configuration (`port`, `dbPath`, `jwtSecret`, `corsOrigin`, `duplicateTestWindowDays`).
- [backend/src/db/database.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/db/database.ts) — SQLite WAL initialization, `PRAGMA foreign_keys = ON`, 9-table schema, and indexes.
- [backend/src/db/seed.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/db/seed.ts) — Repeatable synthetic seed script (`DEMO-AARAV-01` clean for live demo; `DEMO-MEERA-02` with Medical College Kolkata baseline).
- [backend/src/middleware/auth.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/middleware/auth.ts) — JWT auth, patient ownership, consent guard, and centralized error handler.
- [backend/src/services/safetyShield.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/safetyShield.ts) — Deterministic allergy clash, duplicate test, and contradiction detection.
- [backend/src/services/sync.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/sync.ts) — Retry-safe Geniffy synchronization and audit logging.
- [backend/src/routes/auth.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/routes/auth.ts) — Demo patient list, login, and `/me`.
- [backend/src/routes/visits.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/routes/visits.ts) — Visit CRUD, pre-save Safety Shield checks, Geniffy sync, and retry endpoint.
- [backend/src/routes/briefing.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/routes/briefing.ts) — 30-second clinical briefing (`recall()`) and pre-prescription `/safety-check`.
- [backend/src/routes/medications.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/routes/medications.ts) — Medication timeline and Geniffy `correctMemory()` updates.
- [backend/src/routes/passport.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/routes/passport.ts) — Care Passport issuance, revocation, and public read-only clinician view.
- [backend/src/routes/privacy.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/routes/privacy.ts) — Consent management, Geniffy `context()` memory transparency, and `forget()` deletion.
- [backend/src/app.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/app.ts) — Express app factory (`createApp(db)`).
- [backend/src/tests/backend.unit.test.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/tests/backend.unit.test.ts) — Offline unit & HTTP integration tests.
- [backend/src/tests/demo.e2e.test.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/tests/demo.e2e.test.ts) — Live Buildathon Demo Scenario (`SSKM -> NRS`).

### Modified
- [.gitignore](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/.gitignore) — Excluded `*.db`, `*.db-wal`, `*.db-shm`, and `backend/data/`.
- [backend/.env.example](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/.env.example) — Added `JWT_SECRET`, `CORS_ORIGIN`, `DB_PATH`.
- [backend/package.json](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/package.json) & `backend/package-lock.json` — Added runtime/security deps and `seed`, `test:unit`, `test:demo` scripts.
- [backend/src/services/memory.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/memory.ts) — Added `listMemories()` and `findMemoryId()` (never guessing IDs).
- [backend/src/index.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/index.ts) — Boots SQLite, runs `seedDatabase(db)`, and starts Express.

---

## 3. Database Schema (SQLite)

9 tables in [backend/src/db/database.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/db/database.ts):
`patients`, `consent_grants`, `hospital_visits`, `medications`, `allergies`, `lab_tests`, `passport_tokens`, `audit_logs`, `geniffy_sync_ops`.

---

## 4. API Endpoints

| Method & Path | Auth / Scope | Purpose |
| :--- | :--- | :--- |
| `GET /health` | Public | Healthcheck |
| `GET /api/auth/demo-patients` | Public | Synthetic demo patient list (no secrets/hashes) |
| `POST /api/auth/login` | Public | Patient login (`{ patientCode, pin }`) -> JWT |
| `GET /api/auth/me` | JWT | Current patient profile |
| `GET /api/patients/:id/visits` | JWT + `clinical_read` | Longitudinal visits with nested meds/allergies/labs |
| `POST /api/patients/:id/visits` | JWT + `clinical_write` | Save structured visit + sync to Geniffy |
| `POST /api/patients/:id/sync/retry` | JWT + `clinical_write` | Retry failed/pending Geniffy visit sync ops |
| `GET /api/patients/:id/briefing?reason=...` | JWT + `clinical_read` | 30s clinical handoff (`recall()` + confirmed records + contradictions) |
| `POST /api/patients/:id/safety-check` | JWT + `clinical_read` | Pre-prescription allergy clash & duplicate test check |
| `GET /api/patients/:id/medications` | JWT + `clinical_read` | Medication history (`active`, `changed`, `discontinued`) |
| `PATCH /api/patients/:id/medications/:medId` | JWT + `clinical_write` | Correct dosage/status + Geniffy `correctMemory()` |
| `POST /api/patients/:id/passport` | JWT + mode consent | Issue time-limited QR token (`emergency` or `handoff`) |
| `GET /api/patients/:id/passport` | JWT | List issued passport tokens (metadata only) |
| `DELETE /api/patients/:id/passport/:tokenId` | JWT | Immediately revoke a passport token |
| `GET /api/passport/:token` | Opaque Token | Read-only clinician passport view (`Cache-Control: no-store`) |
| `GET /api/patients/:id/consent` | JWT | View consent grants |
| `PATCH /api/patients/:id/consent` | JWT | Grant/revoke consent scope |
| `GET /api/patients/:id/memory` | JWT | Memory transparency (`context()`, `listMemories()`, sync ops, audits) |
| `DELETE /api/patients/:id/memory` | JWT | Cancel pending syncs, `forget()` Geniffy space, purge local records |

---

## 5. Actual Verification & Test Results

All checks executed after the final code edit:

| Check | Command | Outcome | Observed Details |
| :--- | :--- | :--- | :--- |
| **TypeScript Typecheck** | `npm run typecheck` | **PASSED** (exit `0`) | Zero type errors (`strict: true`, `NodeNext`). |
| **Production Build** | `npm run build` | **PASSED** (exit `0`) | Compiled `src/` to `dist/` cleanly. |
| **Offline Unit & API Suite** | `npm run test:unit` | **PASSED** (exit `0`) | All 8 test groups passed (Safety Shield, auth/401, cross-patient 403, validation 400, consent 403, Geniffy offline degradation, passport issue/revoke/expiry, sync cancel). |
| **Synthetic Seed Script** | `npm run seed` | **PASSED** (exit `0`) | Seeded `DEMO-AARAV-01` and `DEMO-MEERA-02`. |
| **Phase 0.3 Live Geniffy Test** | `npm run test:memory` | **PASSED** (exit `0`) | `sourceId=7d3fb47afd8d4460be2b309fe9bddfda`, `memoryId=38711`, cross-process recall, isolation, deletion. |
| **Buildathon Demo E2E** | `npm run test:demo` | **PASSED** (exit `0`) | SSKM save (`sourceId=829f45e4a1fd4a3c85167ee50695503c`) -> NRS briefing recall -> Amoxicillin & CBC alerts -> med correction (`memoryId=38717`) -> full deletion. |
| **Dependency Audit** | `npm audit --omit=dev` | **PASSED** (exit `0`) | `found 0 vulnerabilities`. |
| **Git Secret & DB Exclusion** | `git check-ignore -v ...` | **PASSED** (exit `0`) | `backend/.env` and `backend/data/caresetu.db*` ignored; `backend/.env.example` tracked. |

---

## 6. Security Boundaries & Known Limitations

- **Security**: Zero secrets/hashes returned by APIs; patient identity derived strictly from verified JWT `sub`; `untrusted_factual_notes` tag enforced on all Geniffy outputs; `Cache-Control: no-store` on passport/memory endpoints.
- **Known Limitations**:
  - Geniffy MCP (Phase 0.4) remains deferred; local Markdown handoffs are used.
  - `SafetyShield` uses a documented demonstration drug-class and test-alias rule set, not a full clinical formulary.
  - Local dev JWT fallback exists when `JWT_SECRET` is unset in non-production environments.

---

## 7. How to Run the Backend & Next Phase

```powershell
cd backend
npm run seed
npm run dev
```

**Next Phase (0.5B)**: Scaffold `frontend/` (React + Vite + TypeScript + Tailwind CSS) with `EN | বাংলা` bilingual UI, Clinician 30-Second Handoff, Safety Shield, Longitudinal Timeline, Care Passport QR, and Memory Transparency dashboard.
