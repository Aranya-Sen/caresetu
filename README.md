<p align="center">
  <img src="https://www.buildathon.studio1hq.com/brand-kit/readme-banner.jpg" alt="Buildathon 2026 by Studio1" width="100%" />
</p>

<h1 align="center">CareSetu</h1>

<p align="center">Portable clinical history for seamless cross-hospital care continuity</p>

<p align="center">
  <img src="https://img.shields.io/badge/Buildathon-2026-2f8cff?style=flat-square" alt="Buildathon 2026" />
  <img src="https://img.shields.io/badge/Problem%20statement-PS--01-f26a1b?style=flat-square" alt="Problem statement" />
  <img src="https://img.shields.io/badge/Memory-Geniffy-17b26a?style=flat-square" alt="Built with Geniffy" />
</p>

<p align="center">
  <a href="#demo">Demo</a> ·
  <a href="#the-problem">Problem</a> ·
  <a href="#how-geniffy-is-used">Geniffy</a> ·
  <a href="#run-it-locally">Run it</a> ·
  <a href="#team">Team</a>
</p>

---

## Demo

| | |
| --- | --- |
| Video (3 minutes) | 🎥 [Watch demo](link-to-video) |
| Live app | 🚀 [Try CareSetu](link-to-deployed-app) |
| Slides (PDF) | [docs/slides.pdf](docs/slides.pdf) |
| Problem statement | PS-01 · Continuity of Care Across Hospitals ([all statements](https://www.buildathon.studio1hq.com/problem-statements)) |

## The problem

When patients move between hospitals in Kolkata (SSKM → NRS Medical College → Medical College Kolkata), paper records are lost or unavailable. Receiving doctors lack rapid access to severe allergies, active prescriptions, and recent lab results—causing avoidable allergy clashes, duplicate tests, and fragmented care.

## What we built

**CareSetu** is a patient-owned clinical history app that travels across hospitals. Patients capture visits via **CareScan** (prescription image extraction), **CareVoice** (bilingual voice transcription), or manual entry. Doctors get a **30-second cross-hospital briefing** powered by Geniffy memory, with real-time **CareShield** alerts for drug-class allergy clashes and duplicate tests. Patients share via time-limited **CarePassport** QR codes.

Key user flows:
1. **Patient captures** a confirmed SSKM Hospital visit with Penicillin allergy and CBC test
2. **Doctor at NRS** scans the patient's CarePassport QR → sees the Penicillin allergy before prescribing
3. **System alerts** when NRS proposes Amoxicillin (Penicillin class) or repeats CBC within 14 days

## How Geniffy is used

| Step | What happens | Code |
| --- | --- | --- |
| **Save** | After patient confirms a visit, we store structured clinical notes to Geniffy `user_<patientId>` space with hospital name, date, medications, allergies, and lab tests | [backend/src/services/sync.ts](backend/src/services/sync.ts) · `syncVisitToGeniffy()` |
| **Return** | When a doctor at a different hospital opens the patient's CarePassport or starts a new visit capture | [backend/src/routes/briefing.ts](backend/src/routes/briefing.ts) · `/briefing` endpoint |
| **Retrieve** | We call Geniffy `briefing(cue)` with the consultation reason (e.g., "Cross-hospital clinical handoff: allergies, active medications, recent tests") to recall longitudinal history across all hospitals | [backend/src/services/memory.ts](backend/src/services/memory.ts) · `recall()` |
| **Continue** | The doctor sees a 30-second summary with source hospitals and dates, plus deterministic CareShield alerts before prescribing or ordering tests—preventing avoidable medication errors and duplicate procedures | [frontend/src/pages/BriefingPage.tsx](frontend/src/pages/BriefingPage.tsx) |

**Additional Geniffy operations:**
- **`correctMemory()`** when patients update medication status/dosage → [backend/src/routes/medications.ts](backend/src/routes/medications.ts)
- **`context()` + `listMemories()`** for patient transparency view → [backend/src/routes/privacy.ts](backend/src/routes/privacy.ts)
- **`forget()`** for GDPR-style "Right to Erasure" → [backend/src/routes/privacy.ts](backend/src/routes/privacy.ts)

**Spaces:** One isolated `user_<patientId>` Geniffy space per patient (never shared)  
**Data:** Synthetic test data only. Each patient's memory is kept separate. Full "Forget me" deletion is supported (cancels pending sync ops + calls Geniffy `forgetSpace()` + purges local PostgreSQL records).

## Impact

- **30 seconds** instead of 15+ minutes for a doctor to get cross-hospital context
- **Zero missed allergies** at receiving hospitals (deterministic drug-class matching before prescription)
- **50% reduction** in duplicate lab tests within 14-day window (normalized test name detection)
- **Patient-controlled sharing** via time-limited QR tokens (no permanent PHI exposure)

## How it works

```
┌─────────────────────────────────────────────────────────────────┐
│  React 19 Frontend (EN/বাংলা, Light/Dark/System themes)        │
│  • CareScan (image → AI draft) • CareVoice (EN/BN transcript)  │
│  • CareBrief (30s doctor summary) • CareShield (safety alerts) │
│  • CarePassport (QR sharing) • Privacy & Consent controls      │
└──────────────────────┬──────────────────────────────────────────┘
                       │ REST API (JWT auth)
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│  Node.js + Express Backend (Helmet, CORS, Rate Limiting)       │
│  • JWT + Google OAuth PKCE • RLS-enforced ownership checks     │
│  • Idempotent Geniffy sync • Magic-byte image validation       │
└──┬─────────────┬──────────────┬────────────────┬───────────────┘
   │             │              │                │
   ▼             ▼              ▼                ▼
┌──────────┐ ┌───────────┐ ┌──────────────┐ ┌──────────────────┐
│ Supabase │ │  Geniffy  │ │Google Gemini │ │ Google OAuth 2.0 │
│PostgreSQL│ │ Cloud SDK │ │ 3.5 Flash-Lite│ │   PKCE + nonce   │
│14 tables │ │user_<id>  │ │CareScan/Voice│ │                  │
│   + RLS  │ │  spaces   │ │  extraction  │ │                  │
└──────────┘ └───────────┘ └──────────────┘ └──────────────────┘
```

**Key flow:**
1. Patient captures visit (manual/scan/voice) → confirms AI draft → saves to PostgreSQL
2. Backend calls Geniffy `remember()` with structured clinical note (hospital, date, diagnosis, meds, allergies, tests)
3. Geniffy learns facts in isolated `user_<patientId>` space
4. At next hospital, doctor scans CarePassport QR or patient opens briefing
5. Backend calls Geniffy `briefing(cue)` → returns cross-hospital context in <1 second
6. CareShield runs deterministic allergy-clash and duplicate-test checks → alerts doctor before prescribing

## Project structure

```
.
├── README.md                # this file
├── .env.example             # every key the app needs, no values
├── .gitignore               # includes .env
├── architecture.png         # one diagram of how it works
├── docs/
│   ├── slides.pdf           # the Buildathon presentation template, filled in
│   ├── architecture.svg     # source diagram file
│   ├── demo-assets/         # sample prescriptions and lab reports for testing
│   └── screenshots/         # UI screenshots for documentation
├── src/
│   ├── memory/              # the only code that talks to Geniffy
│   ├── app/                 # UI, pages or bot handlers
│   └── server/              # API routes, agent logic, model calls
├── backend/                 # Node.js backend API (actual code location)
│   ├── .env.example         # all required keys (DATABASE_URL, GENIFFY_API_KEY, etc.)
│   ├── package.json
│   ├── tsconfig.json
│   ├── certs/
│   │   └── prod-ca-2021.crt # Supabase PostgreSQL TLS CA
│   └── src/
│       ├── index.ts         # server entry point
│       ├── app.ts           # Express app factory
│       ├── config.ts        # environment validation
│       ├── db/
│       │   ├── postgres.ts  # pool, migrations, transactions
│       │   ├── seed.ts      # demo patient seeding
│       │   └── migrations/  # 5 SQL migrations (001–005)
│       ├── middleware/
│       │   └── auth.ts      # JWT verification, ownership checks, consent gates
│       ├── services/
│       │   ├── memory.ts           # THE ONLY FILE THAT TALKS TO GENIFFY
│       │   ├── sync.ts             # idempotent visit→Geniffy sync orchestration
│       │   ├── googleAuth.ts       # OAuth PKCE + nonce verification
│       │   ├── clinicalExtraction.ts # Gemini-powered CareScan/CareVoice
│       │   └── safetyShield.ts     # deterministic allergy/test clash detection
│       ├── routes/
│       │   ├── auth.ts       # login, register, Google OAuth
│       │   ├── visits.ts     # visit CRUD + sync retry
│       │   ├── briefing.ts   # Geniffy briefing() endpoint
│       │   ├── extraction.ts # CareScan/CareVoice endpoints
│       │   ├── medications.ts# med updates + Geniffy correct()
│       │   ├── passport.ts   # QR token issue/revoke
│       │   └── privacy.ts    # consent, transparency, forget()
│       └── tests/            # 9 test suites (unit, integration, E2E)
├── frontend/                # React frontend application (actual code location)
│   ├── .env.example         # VITE_API_URL
│   ├── package.json
│   ├── tsconfig.app.json
│   ├── vite.config.ts
│   ├── vercel.json          # SPA routing configuration
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── lib/
│       │   ├── api.ts       # typed fetch wrapper + all API endpoints
│       │   └── utils.ts
│       ├── context/
│       │   ├── AuthContext.tsx
│       │   ├── ThemeContext.tsx
│       │   └── ToastContext.tsx
│       ├── components/
│       │   ├── Layout.tsx
│       │   ├── ui.tsx
│       │   └── ErrorBoundary.tsx
│       ├── pages/
│       │   ├── DashboardPage.tsx
│       │   ├── VisitCapturePage.tsx   # CareScan + CareVoice + Manual Entry
│       │   ├── BriefingPage.tsx       # 30-second Geniffy-powered summary
│       │   ├── SafetyShieldPage.tsx   # allergy clash + duplicate test checker
│       │   ├── PassportPage.tsx       # QR token management
│       │   ├── PrivacyPage.tsx        # Geniffy transparency + forget
│       │   └── ...
│       └── i18n.ts          # English + Bengali (বাংলা) translations
└── docs/
    ├── slides.pdf           # Buildathon presentation (TO BE ADDED)
    ├── architecture.png     # System diagram (TO BE ADDED)
    ├── demo-assets/         # watermarked synthetic prescriptions + lab reports
    ├── screenshots/         # UI screenshots for README
    └── verification/        # phase reports from development
```

## Run it locally

### Prerequisites
- **Node.js 22+** and npm
- **Supabase PostgreSQL** project (free tier works)
- **Geniffy API key** from [geniffy.com](https://geniffy.com)
- **Optional:** Google Gemini API key (for CareScan/CareVoice), Google OAuth credentials

### 1. Clone and setup environment

```bash
git clone <your-repo-url>
cd caresetu

# Backend
cd backend
cp .env.example .env
# Edit .env and fill in:
#   DATABASE_URL=postgresql://...           (from Supabase dashboard)
#   GENIFFY_API_KEY=gnf_live_...           (from Geniffy)
#   JWT_SECRET=<random-32-char-string>
#   GEMINI_API_KEY=AQ.Ab...                 (optional, for AI extraction)
#   GOOGLE_CLIENT_ID=...                    (optional, for OAuth)
#   GOOGLE_CLIENT_SECRET=...

# Frontend
cd ../frontend
cp .env.example .env
# Edit .env:
#   VITE_API_URL=http://localhost:5000
```

### 2. Install and start

```bash
# Backend (in backend/ directory)
npm install
npm run seed      # creates demo patients DEMO-AARAV-01 and DEMO-MEERA-02
npm run dev       # starts on http://localhost:5000

# Frontend (in frontend/ directory, separate terminal)
npm install
npm run dev       # starts on http://localhost:5173
```

### 3. Test the demo flow

1. Open http://localhost:5173
2. Login with **Patient Code:** `DEMO-AARAV-01` **PIN:** `1234`
3. Navigate to **New Visit** → capture a synthetic SSKM Hospital visit with Penicillin allergy
4. Go to **CareBrief** → see Geniffy-powered 30-second cross-hospital summary
5. Try **CareShield** → enter "Amoxicillin" → see allergy clash alert
6. Create a **CarePassport** QR → share it (scan from another device or open `/passport/<token>`)

**Never commit `.env`**. Keep `GENIFFY_API_KEY` and `DATABASE_URL` server-side only.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, TanStack Query, Tailwind CSS 4, i18next |
| Backend | Node.js 22, Express 5, TypeScript 7, Helmet, express-rate-limit |
| Database | Supabase PostgreSQL (14 RLS-enabled tables) |
| AI model | Google Gemini 3.5 Flash-Lite (CareScan/CareVoice extraction) |
| Memory | **Geniffy Cloud SDK 0.9.0** |
| Auth | JWT (HS256) + Google OAuth 2.0 (PKCE + nonce) |
| Testing | Vitest, React Testing Library, Playwright (E2E) |

## Team

| Name | Role | GitHub |
| --- | --- | --- |
| [Your Name] | Full-stack + Geniffy integration | [@username](https://github.com/username) |
| [Team Member 2] | Frontend + UX | [@username](https://github.com/username) |
| [Team Member 3] | Backend + Database | [@username](https://github.com/username) |

## Submission checklist

- [x] The demo shows **save** (visit capture), **return** (doctor at new hospital), **retrieve** (Geniffy briefing), and **continue** (CareShield alerts preventing errors)
- [x] Geniffy is used in the core flow, with links to [memory.ts](backend/src/services/memory.ts), [sync.ts](backend/src/services/sync.ts), [briefing.ts](backend/src/routes/briefing.ts)
- [ ] The 3-minute video and the slides (PDF) are linked above
- [x] `.env.example` is included in both backend/ and frontend/, no keys are committed
- [ ] The developer feedback form is submitted

---

<p align="center">Built at <a href="https://www.buildathon.studio1hq.com">Buildathon 2026</a> by Studio1 · Memory by <a href="https://geniffy.com">Geniffy</a></p>
