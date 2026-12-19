import { Router, type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import type { Pool } from "pg";
import { z } from "zod";
import {
  createRequireAuth,
  createRequireConsent,
  HttpError,
  requirePatientOwnership,
} from "../middleware/auth.js";
import {
  extractFromImage,
  extractFromTranscript,
  isGeminiConfigured,
  MAX_SCAN_FILE_BYTES,
  type GeminiRunner,
} from "../services/clinicalExtraction.js";
import { recordAudit } from "../services/sync.js";

const transcriptSchema = z.object({
  transcript: z.string().trim().min(3).max(8000),
});

export interface ExtractionRouterDeps {
  geminiRunner?: GeminiRunner;
}

export function createExtractionRouter(
  pool: Pool,
  deps: ExtractionRouterDeps = {}
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(pool);
  const requireWriteConsent = createRequireConsent(pool, "clinical_write");

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SCAN_FILE_BYTES },
  });

  const extractionLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
  });

  router.get("/extraction/status", (_req: Request, res: Response) => {
    res.json({ configured: isGeminiConfigured() });
  });

  router.post(
    "/:id/extract-transcript",
    extractionLimiter,
    requireAuth,
    requirePatientOwnership,
    requireWriteConsent,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { transcript } = transcriptSchema.parse(req.body);
        const result = await extractFromTranscript(transcript, deps.geminiRunner);

        await recordAudit(pool, req.auth!.patientId, `patient:${req.auth!.patientId}`, "TRANSCRIPT_EXTRACTED", {
          model: result.model,
          requiresConfirmation: true,
        });

        res.json({
          source: "carevoice_transcript",
          requiresConfirmation: true,
          confirmed: false,
          model: result.model,
          draft: result.draft,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/:id/extract-prescription",
    extractionLimiter,
    requireAuth,
    requirePatientOwnership,
    requireWriteConsent,
    (req: Request, res: Response, next: NextFunction) => {
      upload.single("image")(req, res, (uploadErr: unknown) => {
        if (uploadErr instanceof multer.MulterError) {
          if (uploadErr.code === "LIMIT_FILE_SIZE") {
            return next(new HttpError(413, "file_too_large", "Uploaded image exceeds the 5 MB limit."));
          }
          return next(new HttpError(400, "upload_error", uploadErr.message));
        }
        if (uploadErr) return next(uploadErr);
        next();
      });
    },
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.file) {
          throw new HttpError(400, "missing_file", "No prescription image file was uploaded.");
        }

        const result = await extractFromImage(req.file.buffer, deps.geminiRunner);

        await recordAudit(pool, req.auth!.patientId, `patient:${req.auth!.patientId}`, "PRESCRIPTION_SCANNED", {
          detectedMime: result.detectedMime,
          model: result.model,
          requiresConfirmation: true,
        });

        res.json({
          source: "carescan_image",
          requiresConfirmation: true,
          confirmed: false,
          detectedMime: result.detectedMime,
          model: result.model,
          draft: result.draft,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
