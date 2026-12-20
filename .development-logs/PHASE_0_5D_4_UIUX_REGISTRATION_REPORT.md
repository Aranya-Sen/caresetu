# CareSetu — Phase 0.5D.4: Professional UI/UX Redesign & Patient Registration Report

**Date**: 2026-12-19  
**Project**: CareSetu (Studio1 Buildathon 2026 — PS-01: Continuity of Care Across Hospitals)  
**Submission Path**: Path 1 — Geniffy inside a product  
**Status**: **READY FOR USER REVIEW & APPROVAL** (No Git commits, pushes, or deployments performed)  
**Geniffy Development MCP**: Deferred (local Markdown handoffs used)

---

## 1. Design System & References

### Color Palette (`frontend/src/index.css` & `frontend/src/components/ui.tsx`)
| Token | Value | Usage |
|---|---|---|
| Primary teal | `#0D9488` | Primary actions, active navigation, brand mark |
| Deep teal | `#115E59` | Hover/active states for primary teal controls |
| Secondary deep navy | `#0F172A` | Secondary buttons & light-mode primary text |
| Complementary coral | `#F97360` | Sparingly used highlights & CTA accents |
| Light background / card | `#F8FAFC` / `#FFFFFF` | Light theme canvas and cards |
| Dark background / card | `#0B1120` / `#151E2E` | Dark theme canvas and cards (`#233047` borders) |
| Semantic status | `#16A34A` / `#D97706` / `#DC2626` | Success, warning, and critical clinical alerts |

### Typography
- Headings: **Plus Jakarta Sans**
- Body / forms / navigation: **Inter**
- Bengali content: **Noto Sans Bengali**
- Numeric values & dates: `.tabular-nums`

### Design References (Read-Only)
- Primary quality reference: `C:\Users\sidha\OneDrive\Desktop\glusync` (read-only; zero files modified, zero credentials copied).
- Open-source pattern/icon references: `lucide-react` (ISC), `shadcn/ui` patterns (MIT), `motion` (MIT), Tailwind CSS v4 (MIT). No unnecessary component libraries added.

---

## 2. Branding & New Components

- **Logo & Favicon**: Original minimal bridge + medical cross SVG in [`frontend/public/caresetu-logo.svg`](../frontend/public/caresetu-logo.svg) and reusable [`frontend/src/components/CareSetuLogo.tsx`](../frontend/src/components/CareSetuLogo.tsx). Used in sidebar, auth headers, onboarding, 404 page, and public read-only doctor passport.
- **Error Boundary**: [`frontend/src/components/ErrorBoundary.tsx`](../frontend/src/components/ErrorBoundary.tsx) wraps the app root with safe recovery without logging patient payloads.
- **404 Page**: [`frontend/src/pages/NotFoundPage.tsx`](../frontend/src/pages/NotFoundPage.tsx) replaces the silent catch-all redirect.

---

## 3. Patient Self-Registration (`POST /api/auth/register`)

### Backend
- **Migration**: [`backend/src/db/migrations/004_patient_registration.sql`](../backend/src/db/migrations/004_patient_registration.sql) adds `email_verified BOOLEAN NOT NULL DEFAULT FALSE` and a unique case-insensitive index `idx_users_lower_email_unique` on `users(LOWER(email)) WHERE email IS NOT NULL`.
- **Route**: [`backend/src/routes/auth.ts`](../backend/src/routes/auth.ts):
  - `POST /api/auth/register` with `express-rate-limit` (20 req / 15 min), Zod validation (`fullName`, `email`, `password` >= 8 chars, `preferredLanguage`, `acceptTerms: true`), duplicate email rejection (`409 email_exists`), `bcryptjs` password hashing, unique `CS-XXXXXXXX` patient code generation, hardcoded `role='patient'`, `email_verified=FALSE`, and safe consent defaults (`clinical_read=TRUE`, `clinical_write=FALSE`, `emergency_passport=FALSE`, `full_handoff=FALSE`).
  - `POST /api/auth/login` now supports `pin` **or** `password` and matches `patient_code`, `LOWER(email)`, or `LOWER(google_email)`.
  - **Security Fix**: `GET /api/auth/demo-patients` now filters `u.patient_code LIKE 'DEMO-%'` so newly registered accounts never appear in the public demo patient picker.

### Frontend
- **Registration Page**: [`frontend/src/pages/RegisterPage.tsx`](../frontend/src/pages/RegisterPage.tsx) — Full name, email, password + confirm password with visibility toggle, preferred language (`en`/`bn`), synthetic-data acknowledgment checkbox, Google sign-in button, inline validation, and link back to Sign In.
- **Onboarding Page**: [`frontend/src/pages/OnboardingPage.tsx`](../frontend/src/pages/OnboardingPage.tsx) — Displays unique `CS-XXXXXXXX` patient code with one-click copy, safe consent default summary, empty clinical history notice, and direct links to `/dashboard` and `/privacy`.
- **API Client & Routing**: Added `api.register` in [`frontend/src/lib/api.ts`](../frontend/src/lib/api.ts); wired `ErrorBoundary`, `/register`, `/onboarding`, and `*` → `NotFoundPage` in [`frontend/src/App.tsx`](../frontend/src/App.tsx).
- **Bugs Caught & Fixed During Playwright Verification**:
  1. **Nested interactive elements**: Styled `<Link>` directly in `OnboardingPage.tsx` and `NotFoundPage.tsx` instead of wrapping `<Button>` inside `<Link>`.
  2. **Onboarding redirect race**: In `RegisterPage.tsx`, changed immediate `<Navigate to="/dashboard" />` check to inspect `hadTokenOnMount` so newly registered users land cleanly on `/onboarding` instead of jumping to `/dashboard`.
  3. **Demo picker privacy leak**: Filtered `GET /api/auth/demo-patients` to `u.patient_code LIKE 'DEMO-%'`.
  4. **Dark-mode contrast**: Added explicit `dark:` text, background, and border classes across `DashboardPage.tsx`, `BriefingPage.tsx`, `SafetyShieldPage.tsx`, `TimelinePage.tsx`, `MedicationsPage.tsx`, `PassportPage.tsx`, `PublicPassportPage.tsx`, and `ui.tsx`.

---

## 4. Verification Results

| Check | Status | Notes |
|---|---|---|
| Backend `npm run typecheck` & `npm run build` | **PASSED** | `tsc --noEmit` and `tsc` exited 0 |
| Backend `npm run test:unit` | **PASSED** | Safety Shield + JWT hardening |
| Backend `npm run test:register` | **PASSED** | Live Supabase PostgreSQL: `004` migration, register, 409 duplicate, consent defaults, email & code login, 0 initial visits, weak password 400 |
| Backend `npm run test:postgres` | **PASSED** | Strict TLS, migrations, RLS, FK/CHECK constraints, cross-patient isolation |
| Backend `npm run test:oauth` | **PASSED** | 14+ tables + RLS, mocked OIDC, single-use exchange, unlink protection |
| Backend `npm run test:extraction` | **PASSED** | Auth/consent enforcement, magic-byte MIME check, prompt wrapping, mocked Gemini |
| Backend `npm audit --omit=dev` | **PASSED** | `0 vulnerabilities` |
| Frontend `npm run typecheck` | **PASSED** | `tsc -b` exited 0 |
| Frontend `npm run lint` | **PASSED** | `oxlint`: `0 warnings and 0 errors` on 33 files |
| Frontend `npm run test` | **PASSED** | `vitest run`: `6/6 tests passed` (incl. `RegisterPage` validation) |
| Frontend `npm run build` | **PASSED** | Built cleanly in `746ms` |
| Frontend `npm audit --omit=dev` | **PASSED** | `0 vulnerabilities` |
| Playwright responsive overflow (`320`, `375`, `768`, `1024`, `1440`, `1920` px) | **PASSED** | `19/19 overflow checks passed` |
| Live registration → onboarding → empty dashboard → demo login | **PASSED** | Disposable test accounts deleted (`DELETED_TEMP_USERS: 3`, then `1`) |
| Secret scan (`backend/src`, `frontend/src`, `docs`) | **PASSED** | `SECRET_HITS: 0` |
| `.gitignore` check (`backend/.env`, `frontend/.env`) | **PASSED** | Both ignored by `.gitignore:15:**/.env` |
| Live Google OAuth browser sign-in | **PENDING MANUAL ACTION** | Mocked/unit/StrictMode regression passed; requires manual Google consent |
| Physical microphone CareVoice (`en-IN`, `bn-IN`) | **PENDING MANUAL ACTION** | Requires manual mic permission and speech input |
| Geniffy Development MCP (`team_caresetu`) | **DEFERRED** | Unresolved OAuth auth; local Markdown handoffs active |

---

## 5. Updated Screenshots (`docs/screenshots/`)

Fresh sanitized synthetic-data screenshots captured via Playwright:
- `redesign-signin-desktop-light.png` / `redesign-signin-desktop-dark.png` / `redesign-signin-mobile-light.png` / `redesign-signin-bengali.png`
- `redesign-register-desktop.png` / `redesign-register-mobile.png`
- `redesign-onboarding.png`
- `redesign-dashboard-empty.png`
- `redesign-dashboard-desktop-light.png` / `redesign-dashboard-desktop-dark.png` / `redesign-dashboard-mobile-light.png`
- `redesign-carebrief-dark.png`
- `redesign-careshield-light.png`
- `redesign-timeline-light.png`
- `redesign-medications-light.png`
- `redesign-privacy-light.png`

---

## 6. Minor Follow-Ups & Next Step

- One cosmetic item noticed in `LandingLoginPage.tsx`: the `Studio1 Buildathon 2026 • PS-01` and `Geniffy Persistent Memory` pill badges remain on the hero card; remove if desired for an even cleaner patient-facing screen.
- All automated checks, builds, audits, responsive tests, and secret scans pass. **Awaiting your approval** before committing, pushing, or resuming Phase 0.5E.1 GitHub publication.
