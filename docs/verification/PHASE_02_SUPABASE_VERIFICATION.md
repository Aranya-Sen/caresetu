# CareSetu — Phase 2: Supabase PostgreSQL Verification

**Date**: 2026-12-19  
**Project**: CareSetu (Studio1 Buildathon 2026 — PS-01)  
**Verdict**: **PASSED** (after fixing 2 real bugs discovered during audit)

---

## Step 2.1 — Database Connectivity
- **Engine**: PostgreSQL `17.12` on `aarch64-unknown-linux-gnu` via Supabase session pooler (port `5432`).
- **TLS**: Client enforces `rejectUnauthorized: true` with `backend/certs/prod-ca-2021.crt` in `backend/src/db/postgres.ts` (never disabled). *(Note: `pg_stat_ssl.ssl=false` inside Postgres reflects the internal hop behind Supabase's Supavisor session pooler, not the client-to-pooler TLS hop.)*
- **Pool Config**: `max: 10`, `idleTimeoutMillis: 30_000`, `connectionTimeoutMillis: 10_000`, idle error listener registered.
- **`GET /health/ready`**: Confirmed live (`{"status":"ready","database":"connected"}`).

---

## Step 2.2 — Database Schema & Migrations
All four migrations exist in `schema_migrations` and re-ran idempotently without error:
1. `001_initial_schema.sql`
2. `002_enable_rls.sql`
3. `003_google_oauth.sql`
4. `004_patient_registration.sql`

- **Tables**: `15` public tables (`14` application tables + `schema_migrations`).
- **`users.email_verified`**: `boolean NOT NULL DEFAULT false`.
- **Unique Indexes on `users`**:
  - `users_pkey` (`id`)
  - `users_email_key` (`email`)
  - `users_google_sub_key` (`google_sub`)
  - `users_patient_code_key` (`patient_code`)
  - `idx_users_lower_email_unique` (**fixed**: now `LOWER(email) WHERE email IS NOT NULL`)
- **Permanent Demo Accounts Intact**:
  - `DEMO-AARAV-01` — Aarav Sen (`en`, `is_deleted=false`)
  - `DEMO-MEERA-02` — Meera Das (`bn`, `is_deleted=false`)

---

## Step 2.3 — Database Security
- **RLS**: Enabled on **15 / 15** public tables (`relrowsecurity = true`).
- **Role Privileges**:
  - `anon`: `rolsuper=false`, `rolbypassrls=false`, `rolcanlogin=false` — zero `SELECT`/`INSERT`/`UPDATE`/`DELETE` grants (Supabase default `REFERENCES,TRIGGER,TRUNCATE` only).
  - `authenticated`: `rolsuper=false`, `rolbypassrls=false`, `rolcanlogin=false` — zero `SELECT`/`INSERT`/`UPDATE`/`DELETE` grants.
  - `postgres` (backend role): `rolsuper=false`, `rolbypassrls=true` — **documented**: Express middleware explicitly enforces JWT auth, patient ownership, and consent on every route rather than relying solely on RLS.
- **SQL & Constraints**: Parameterized queries throughout (`$1`, `$2`, ...); PK, FK, CHECK, and UNIQUE constraints verified across all tables by `npm run test:postgres`.
- **Cross-Patient Isolation & Consent**: Verified by `npm run test:postgres` (401/403 enforced).

---

## Step 2.4 — Data Persistence Across Backend Restart
1. Created disposable patient `CS-3D667E22` via `POST /api/auth/register`.
2. Enabled `clinical_write` consent via `PATCH /api/patients/:id/consent`.
3. Saved synthetic visit `18aa51af-f44c-45f4-8ff1-2e9299ce4dd5` (`SSKM Hospital`).
4. Stopped backend process (PID `26460`) and started a fresh backend process (PID `32636`).
5. Logged in again using email + password and retrieved the exact visit (`SSKM Hospital`, `Synthetic persistence check`).
6. Cleaned up via `DELETE /api/patients/:id/memory` (`HTTP 200`) and hard-deleted the disposable user row (`DELETED_P2_PERSIST: 1`).

---

## Step 2.5 — Registration Database Integrity
- Atomic `BEGIN`/`COMMIT`/`ROLLBACK` creation of `users`, `patient_profiles`, and 4 `patient_consents` rows (`clinical_read=TRUE`, `clinical_write=FALSE`, `emergency_passport=FALSE`, `full_handoff=FALSE`).
- Passwords hashed with `bcryptjs`.
- Unique `CS-XXXXXXXX` patient codes verified.
- Concurrent duplicate case-insensitive registration race test: **`[201, 409]`** (fixed from `[201, 500]`).
- Public demo picker leak check (`GET /api/auth/demo-patients`): **`0` non-DEMO accounts leaked**.

---

## Step 2.6 — Automated Verification Results
| Command | Exit Code | Result |
|---|---|---|
| `npm run typecheck` | `0` | PASSED |
| `npm run build` | `0` | PASSED |
| `npm run test:postgres` | `0` | PASSED (4/4 test blocks) |
| `npm run test:register` | `0` | PASSED |
| `phase2-audit.mjs` | `0` | PASSED (`[201, 409]`, `15/15` RLS, `0` leaks) |
| `phase2-persist.mjs` (restart persistence) | `0` | PASSED |

---

## Bugs Discovered & Fixes Applied
1. **`idx_users_lower_email_unique` pointed at `lower(google_email)`** instead of `lower(email)` due to an earlier draft of `004_patient_registration.sql` being applied before editing. **Fix**: Dropped and recreated `idx_users_lower_email_unique` on `LOWER(email) WHERE email IS NOT NULL`.
2. **Concurrent duplicate email registration returned HTTP `500`** instead of `409` when hitting PostgreSQL unique constraint `23505`. **Fix**: Caught `code === "23505"` in [auth.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/routes/auth.ts) and mapped it to `HttpError(409, "email_exists", ...)`.

## Remaining Limitations
- `anon` and `authenticated` roles retain Supabase's default non-CRUD table grants (`REFERENCES,TRIGGER,TRUNCATE`), though `rolcanlogin=false` and zero `SELECT`/`INSERT`/`UPDATE`/`DELETE` privileges exist.
- Backend `postgres` role bypasses RLS (`rolbypassrls=true`); authorization is enforced at the Express layer.
- Live Google OAuth browser sign-in and CareVoice physical microphone checks remain scheduled for Phases 4 and 7.

**Verdict: PASSED — Ready for Phase 3 upon approval.**
