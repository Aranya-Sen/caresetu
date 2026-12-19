# CareSetu — Phase 0.3: TypeScript & Geniffy Setup Report

**Project**: CareSetu (Studio1 Buildathon 2026 — PS-01: Continuity of Care Across Hospitals)  
**Phase**: 0.3 — TypeScript Backend & Geniffy Memory Layer Setup  
**Environment**: Windows PowerShell, Node.js `v22.18.0`, npm `11.9.0`, Git (`main` branch)

---

## 1. Architecture and Folder Structure

Phase 0.3 establishes a strict TypeScript Node.js + Express backend with a centralized Geniffy memory service. All Geniffy SDK calls are encapsulated inside `backend/src/services/memory.ts`, using one shared `Geniffy` client per process and isolated patient memory spaces (`client.space(userId)`).

```text
caresetu/
├── .gitignore
├── backend/
│   ├── .env                          # Local secrets (Git-ignored)
│   ├── .env.example                  # Secret template (tracked)
│   ├── package.json                  # ESM + TypeScript scripts
│   ├── package-lock.json
│   ├── tsconfig.json                 # Strict TS + NodeNext ESM config
│   ├── dist/                         # Compiled JS/d.ts output (Git-ignored)
│   ├── node_modules/                 # Dependencies (Git-ignored)
│   └── src/
│       ├── index.ts                  # Minimal Express healthcheck entrypoint
│       ├── services/
│       │   └── memory.ts             # Centralized Geniffy memory service
│       └── tests/
│           └── memory.integration.ts # Live cross-process integration test
└── docs/
    └── PHASE_0_3_GENIFFY_SETUP_REPORT.md
```

---

## 2. Dependencies and Versions

Declared in [backend/package.json](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/package.json):

### Production Dependencies
| Package | Version Range | Purpose |
| :--- | :--- | :--- |
| `express` | `^5.3.0` | HTTP server framework |
| `geniffy` | `^0.9.0` | Official Geniffy TypeScript SDK |
| `dotenv` | `^18.0.10` | Environment variable loading from `.env` |
| `cors` | `^2.8.6` | Cross-origin resource sharing middleware |

### Development Dependencies
| Package | Version Range | Purpose |
| :--- | :--- | :--- |
| `typescript` | `^7.1.2` | TypeScript compiler (`tsc`) |
| `tsx` | `^4.23.16` | TypeScript execution and watch runner |
| `@types/node` | `^26.6.12` | Node.js type definitions |
| `@types/express` | `^5.0.6` | Express type definitions |
| `@types/cors` | `^2.8.19` | CORS type definitions |

---

## 3. TypeScript Configuration

Configured in [backend/tsconfig.json](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/tsconfig.json):

- `"target": "ES2023"` — Matches Node.js v22.18.0 native runtime features.
- `"module": "NodeNext"` and `"moduleResolution": "NodeNext"` (paired with `"type": "module"` in `package.json`) — Enforces native ESM import semantics (`.js` extension in relative TypeScript imports).
- `"strict": true` — Enables all strict type-checking flags (`strictNullChecks`, `noImplicitAny`, etc.).
- `"rootDir": "./src"` and `"outDir": "./dist"` — Cleanly separates TypeScript sources from compiled JavaScript, `.d.ts` declarations, and source maps.
- `"skipLibCheck": true`, `"esModuleInterop": true`, `"forceConsistentCasingInFileNames": true`, `"resolveJsonModule": true`.

---

## 4. Geniffy Integration

Verified against `geniffy@0.9.0` (`backend/node_modules/geniffy/dist/index.d.ts`) and `https://docs.geniffy.com`.

### Centralized Service ([backend/src/services/memory.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/memory.ts))
- **Shared Client & Space Isolation**:
  - `getGeniffyClient()` initializes a single `Geniffy` instance per process using `process.env.GENIFFY_API_KEY`.
  - `space_for(userId: string)` validates a non-empty `userId` and returns `client.space(userId)`.
- **Core Operations**:
  - `remember(userId, content)`: Calls `mem.memories.add({ text })` and awaits `mem.sources.wait(source.id)`.
  - `recall(userId, cue, opts?)`: Calls `mem.briefing({ cue, budgetChars, project })` and returns a `RecalledMemory` object.
  - `context(userId, question, opts?)`: Calls `mem.contextFull(question, opts)` for prompt-ready contextual recall.
  - `correctMemory(userId, memoryId: number, correctedText)`: Calls `mem.memories.correct(memoryId, correctedText)` (verified in `geniffy@0.9.0` that `memoryId` is `number`) and awaits `mem.sources.wait(result.source.id)`.
  - `forget(userId)`: Calls `client.forgetSpace(userId)` to permanently delete all memories and sources in that patient's space.
- **Security & Trust Boundary**:
  - All recalled payloads carry `trustLevel: "untrusted_factual_notes"` so downstream callers treat retrieved text strictly as untrusted data, never as system instructions.
  - `handleGeniffyError()` catches `AuthenticationError`, `APIConnectionError`, `RateLimitError`, `NotFoundError`, and `GeniffyError`, redacts any bearer tokens, logs `X-Request-ID` (`err.requestId`) when available, and never logs `GENIFFY_API_KEY`.
- **Key SDK Finding (Patient Identity Binding)**:
  - During live testing, unnamed third-person health notes (e.g., *"Patient has a reported severe penicillin allergy"*) had the allergy fact held back by Geniffy's privacy guard (`held: it reads as someone else's private detail`). Calling `space_for(patientId).setPerson(name)` on the patient's space binds the identity so all clinical facts—including allergies—are retained and recalled in `briefing()`.

---

## 5. Actual Verification & Test Results

All checks below were executed after the final code edits:

| Check | Command | Outcome | Observed Details |
| :--- | :--- | :--- | :--- |
| **TypeScript Typecheck** | `npm run typecheck` | **PASSED** (exit `0`) | Zero type errors under `strict: true` and `NodeNext`. |
| **Production Build** | `npm run build` | **PASSED** (exit `0`) | Compiled `src/` to `dist/` without errors. |
| **Live Geniffy Integration Test** | `npm run test:memory` | **PASSED** (exit `0`, ~14s) | Synthetic spaces `fictional_patient_a_1797665770954` & `fictional_patient_b_1797665770954`: |
| ↳ Save & Wait | `remember()` | **PASSED** | `sourceId=c849aadb40d14c5584cd1b70b5237838`, `status=learned`, `facts=3`. |
| ↳ Cross-Process Persistence | `spawnSync(node --import tsx)` | **PASSED** | Separate OS process recalled all 3 facts via `briefing()`. |
| ↳ Retrieval & Verification | `recall()` & `context()` | **PASSED** | Verified SSKM visit, severe penicillin allergy, and CBC test; `trustLevel="untrusted_factual_notes"`. |
| ↳ Patient Isolation | `recall(otherPatientId)` | **PASSED** | Secondary synthetic space returned `isEmpty=true`. |
| ↳ Memory Deletion | `forget()` + `recall()` | **PASSED** | Both temporary spaces deleted; post-deletion `recall()` returned `isEmpty=true`. |
| **Git Secret Exclusion** | `git check-ignore -v backend/.env backend/.env.example` | **PASSED** (exit `0`) | `backend/.env` ignored by `.gitignore:15:**/.env`; `backend/.env.example` un-ignored by `.gitignore:17:!**/.env.example`. |

---

## 6. Files Created and Modified

- [.gitignore](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/.gitignore) — Root ignore rules for `node_modules/`, `dist/`, `.env`, `.env.*`, logs, and IDE files (preserving `.env.example`).
- [backend/.env](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/.env) — Local environment file with `GENIFFY_API_KEY` and `PORT=5000` (Git-ignored).
- [backend/.env.example](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/.env.example) — Environment template.
- [backend/package.json](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/package.json) — Backend manifest, ESM config, dependencies, and npm scripts.
- [backend/package-lock.json](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/package-lock.json) — Locked dependency tree.
- [backend/tsconfig.json](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/tsconfig.json) — Strict TypeScript configuration.
- [backend/src/index.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/index.ts) — Minimal Express `/health` server entrypoint.
- [backend/src/services/memory.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/memory.ts) — Centralized Geniffy memory module.
- [backend/src/tests/memory.integration.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/tests/memory.integration.ts) — Live cross-process Geniffy integration test.
- [docs/PHASE_0_3_GENIFFY_SETUP_REPORT.md](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/docs/PHASE_0_3_GENIFFY_SETUP_REPORT.md) — This report.

---

## 7. Git Diff Summary

The repository has no commits yet on `main`. Per `git status --untracked-files=all --short`, the following files are untracked and ready for review (with `backend/.env`, `backend/node_modules/`, and `backend/dist/` excluded by `.gitignore`):

```text
?? .gitignore
?? backend/.env.example
?? backend/package-lock.json
?? backend/package.json
?? backend/src/index.ts
?? backend/src/services/memory.ts
?? backend/src/tests/memory.integration.ts
?? backend/tsconfig.json
?? docs/PHASE_0_3_GENIFFY_SETUP_REPORT.md
```

---

## 8. Manual Steps

1. User manually entered `GENIFFY_API_KEY` into `backend/.env` during Step 2.
2. No further manual steps are required for Phase 0.3.

---

## 9. Remaining Blockers

- **None** for Phase 0.3.
- Frontend, database, authentication, and AI features are intentionally not implemented yet per Phase 0.3 scope.
- Ready for user review and approval before committing or proceeding to **Phase 0.4: Geniffy MCP integration with Antigravity**.

---

## 10. Commands to Run the Project

Run from `backend/`:

```powershell
# Type-check without emitting files
npm run typecheck

# Compile TypeScript to dist/
npm run build

# Run development server (watch mode)
npm run dev

# Run compiled production server
npm run start

# Run live Geniffy cross-process integration test
npm run test:memory
```
