# CareSetu — Phase 2 Closure & Phase 3 Authentication Verification

**Date**: 2026-12-19  
**Project**: CareSetu (Studio1 Buildathon 2026 — PS-01)  
**Verdict**: **PASSED**

---

## Step 2.7 — Database Security Closure
- Created migration [`backend/src/db/migrations/005_security_hardening.sql`](../../backend/src/db/migrations/005_security_hardening.sql):
  - Drops and recreates `idx_users_lower_email_unique` on `LOWER(email) WHERE email IS NOT NULL`.
  - Runs `REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;`.
- Applied idempotently against Supabase PostgreSQL.
- Verified effective privileges via `information_schema.role_table_grants`:
  - **`ANON_AUTH_GRANTS_AFTER_005: 0`** (zero table grants remaining for `anon` or `authenticated`).
- Updated [`backend/src/routes/auth.ts`](../../backend/src/routes/auth.ts):
  - `POST /api/auth/register` uses `SAVEPOINT sp_insert_user` and retries `CS-XXXXXXXX` generation up to 3 times if PostgreSQL raises `23505` on `users_patient_code_key`.
  - Other `23505` violations inspect `err.constraint`: `email`-related constraints return `409 email_exists`; any other constraint returns `409 conflict`.

---

## Step 3.1 – 3.6 — Authentication, Registration, JWT & UI/UX
- **Google OAuth Status Badge Fixed** ([`LandingLoginPage.tsx`](../../frontend/src/pages/LandingLoginPage.tsx)):
  - Distinguishes `isLoading` (`Checking...`), `isError` (`Server Offline`), `!configured` (`Not Configured`), and `configured` (clean clickable button with no badge).
  - Screenshot [`phase3-signin-live.png`](../screenshots/phase3-signin-live.png) confirms **zero** `"Setup Pending"` badge when backend is online.
- **Login Form Upgraded** ([`LandingLoginPage.tsx`](../../frontend/src/pages/LandingLoginPage.tsx)):
  - Replaced legacy `"4-Digit PIN"` label with `"Email or Patient Code"` and `"Password or PIN"`.
  - Added password visibility toggle (`Eye`/`EyeOff`), `autoComplete` attributes, `<CareSetuLogo />`, and React Router `<Link to="/register">`.
- **Session Hardening** ([`AuthContext.tsx`](../../frontend/src/context/AuthContext.tsx)):
  - Only clears `sessionStorage` JWT on HTTP `401`, `403`, or `404` from `/api/auth/me` — aborted requests or transient network blips no longer wipe valid sessions.
- **Live Playwright Verification (`phase3-playwright.mjs`)**:
  - `[PASS]` Live Sign In page — Google OAuth ready, no Setup Pending, new labels & logo
  - `[PASS]` Registration validation, password visibility toggle, terms checkbox, unique `CS-XXXXXXXX` code (`CS-9588733F`), redirect to `/onboarding`
  - `[PASS]` Empty clinical dashboard with safe consent defaults
  - `[PASS]` Login via **Email + Password**
  - `[PASS]` Browser refresh preserves session on `/dashboard`
  - `[PASS]` Invalid credentials rejected (`Invalid patient code...`)
  - `[PASS]` Login via **Patient Code + Password**
  - `[PASS]` Switch to `DEMO-AARAV-01` clears query cache with zero leakage of previous patient data
  - Cleaned up all 3 disposable test accounts (`DELETED_P3_UI_USERS: 3`).

---

## Step 3.7 — Automated Verification Results
| Suite | Exit Code | Result |
|---|---|---|
| Backend `npm run typecheck` | `0` | PASSED |
| Backend `npm run build` | `0` | PASSED |
| Backend `npm run test:unit` | `0` | PASSED (Safety Shield + JWT hardening) |
| Backend `npm run test:register` | `0` | PASSED |
| Backend `npm run test:postgres` | `0` | PASSED (4/4 blocks) |
| Backend `npm run test:oauth` | `0` | PASSED (5/5 blocks, mocked OIDC) |
| Frontend `npm run typecheck` | `0` | PASSED |
| Frontend `npm run lint` | `0` | PASSED (`oxlint`: 0 warnings, 0 errors on 33 files) |
| Frontend `npm run test` | `0` | PASSED (`vitest`: 6/6 tests) |
| Frontend `npm run build` | `0` | PASSED (`762ms`) |
| Playwright `phase3-playwright.mjs` | `0` | PASSED |

## Screenshots
- [`docs/screenshots/phase3-signin-live.png`](../screenshots/phase3-signin-live.png)
- [`docs/screenshots/phase3-register-live.png`](../screenshots/phase3-register-live.png)

## Remaining Items
- Live Google OAuth browser sign-in is scheduled next in **Phase 4**.
- CareVoice physical microphone checks remain scheduled for **Phase 7**.

**Verdict: PASSED — Awaiting approval for Phase 4 (Google OAuth complete verification).**
