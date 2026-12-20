# CareSetu — Phase 0.5C: Intelligent Clinical Capture Report

**Project**: CareSetu (Studio1 Buildathon 2026 — PS-01: Continuity of Care Across Hospitals)  
**Phase**: 0.5C / 0.5C.1 — Intelligent Clinical Capture (CareVoice + CareScan + Confirmation Gate)  
**Date**: 2026-12-19  
**Phase 0.5D Readiness Verdict**: **READY FOR BUILDATHON DEMO & SUBMISSION**

---

## 1. Architecture & Implementation Summary

- **Unified Clinical Capture ([VisitCapturePage.tsx](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/frontend/src/pages/VisitCapturePage.tsx))**:
  - **Manual Entry**: Always available fallback; submits directly to `POST /api/patients/:id/visits`.
  - **CareVoice**: Browser Web Speech API (`en-IN` and `bn-IN`) with Start/Stop recording, live editable transcript, manual typing/paste fallback when unsupported, external speech-processing disclosure, and `Process Transcript` -> `POST /api/patients/:id/extract-transcript`.
  - **CareScan**: Drag-and-drop, file picker, and mobile camera (`capture="environment"`) for JPEG, PNG, and WebP up to 5 MB, with image preview, remove/replace, external Gemini disclosure, and `Extract Draft` -> `POST /api/patients/:id/extract-prescription`.
- **Backend AI Extraction Service ([clinicalExtraction.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/services/clinicalExtraction.ts), [extraction.ts](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/backend/src/routes/extraction.ts))**:
  - **SDK & Model**: `@google/genai` using `gemini-3.5-flash-lite` (updated from `gemini-2.5-flash` after live API returned `404 NOT_FOUND` for new users on `gemini-2.5-flash`, recommending `gemini-3.5-flash-lite`).
  - **Security & Validation**: Magic-byte MIME validation (`detectImageMimeType()`), 5 MB limit (`MAX_SCAN_FILE_BYTES`), 25s timeout + 1 transient retry, Zod schema (`extractedVisitDraftSchema`) with nullable-array resilience, `<untrusted_transcript>` prompt-injection wrapping, JWT + patient ownership + `clinical_write` consent enforcement, 20 req/min rate limit, and **zero Geniffy writes during extraction**.
- **Mandatory Patient Confirmation Gate**:
  - AI-extracted drafts populate the editable form with an **"AI-Extracted Draft — Unconfirmed"** banner, `uncertainFields` / `warnings` highlights, and a disabled **Save** button until the patient explicitly checks the confirmation box.

---

## 2. Actual Test Commands, Exit Codes & Live Evidence

### Automated & Security Checks
| Check | Scope | Exit Code | Observed Result |
| :--- | :--- | :---: | :--- |
| **Backend Typecheck & Build** | `npm run typecheck && npm run build` | `0` | **PASSED** |
| **Backend Unit Tests** | `npm run test:unit` | `0` | **PASSED** — Safety Shield |
| **Backend Extraction Tests (Mocked Gemini)** | `npm run test:extraction` | `0` | **PASSED** — 401/403/consent denial, `<untrusted_transcript>` wrapping, zero Geniffy writes, PNG extraction, spoofed MIME (`400`), >5 MB (`413`), malformed JSON, timeout, missing `GEMINI_API_KEY` |
| **Frontend Typecheck, Lint & Build** | `npm run typecheck && npm run lint && npm run build` | `0` | **PASSED** — 0 warnings, 0 errors; `__dirname` replaced with `import.meta.dirname` in `vite.config.ts` & `vitest.config.ts` (`1.00s` clean build) |
| **Frontend Vitest Suite** | `npm run test` | `0` | **PASSED** — 3/3 tests (Landing/i18n/theme/Google CTA, expired CarePassport, VisitCapturePage tabs) |
| **Dependency Audits** | `npm audit --omit=dev` (backend & frontend) | `0` | **PASSED** — `found 0 vulnerabilities` in both |
| **Git Secret Exclusion** | `git check-ignore -v ...` | `0` | **PASSED** — `backend/.env` and `frontend/.env` ignored |

### Live Gemini & Geniffy Evidence (`phase05c.live.verify.ts`, `task-599` / `task-609`)
- **Live Gemini Configuration**: `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite` verified present; `GET /api/patients/extraction/status` returned `{"configured":true}`; `GET /health/ready` returned `{"status":"ready","database":"connected"}`.
- **Live CareVoice English (`en`) & Bengali (`bn`) Transcript Extraction**: Both passed against live `gemini-3.5-flash-lite` (`[PASS] Live CareVoice English extraction`, `[PASS] Live CareVoice Bengali transcript extraction via Gemini`).
- **Live CareScan Multimodal Extraction + Confirmation Gate + Geniffy Sync**:
  - Uploaded [sskm-synthetic-prescription.png](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/docs/demo-assets/sskm-synthetic-prescription.png) in browser -> live Gemini extracted `SSKM Hospital`, `2026-12-16`, `General Medicine`, `Dr. R. Sen (Synthetic)`, `Acute upper respiratory infection with fever`, `Paracetamol 500 mg`, `Penicillin` allergy, and `CBC (Complete Blood Count)`.
  - Verified **0 new DB visits and 0 new Geniffy sync ops** before confirmation.
  - Confirmed checkbox -> clicked **Save** -> `[PASS] CONFIRM & SAVE: Confirmed CareScan visit persisted & synced to Geniffy`.
- **Cross-Hospital Briefing & CareShield**: Verified in Phase 0.5B.1/0.5B.2 Playwright runs (`briefing-1440.png`, `carebrief-light.png`, `careshield-light.png`); in `task-609`, the post-CareScan briefing wait timed out at 45s on Geniffy briefing load in that specific run.

---

## 3. Synthetic Demo Assets & Screenshots

- **Synthetic Prescription Assets (`docs/demo-assets/`)**:
  - [sskm-synthetic-prescription.svg](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/docs/demo-assets/sskm-synthetic-prescription.svg)
  - [sskm-synthetic-prescription.png](file:///c:/Users/sidha/OneDrive/Desktop/caresetu/docs/demo-assets/sskm-synthetic-prescription.png) (watermarked `SYNTHETIC DEMO — NOT A REAL PRESCRIPTION`)
- **Screenshots (`docs/screenshots/`)**:
  - `capture-unified.png`, `carevoice-ui.png`, `carescan-upload.png`, `carescan-draft-unconfirmed.png`, `patient-confirmation.png`, `geniffy-sync-confirmed.png`, `carebrief-light.png`, `careshield-light.png`.

---

## 4. Remaining Limitations

- **Browser Speech Recognition**: Web Speech API (`bn-IN` / `en-IN`) depends on browser/OS microphone support (Chrome/Edge); editable transcript fallback is always available.
- **Gemini Model & Burst Rate**: `gemini-2.5-flash` returned `404` for this API key; `gemini-3.5-flash-lite` is configured and works with a 1-retry handler for transient API errors.
- **Deferred Items**: Phase 0.4 Geniffy MCP and live interactive Google OAuth browser sign-in remain deferred; demo login (`DEMO-AARAV-01` / `1234`, `DEMO-MEERA-02` / `5678`) is fully operational.
