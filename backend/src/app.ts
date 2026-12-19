import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import type { Pool } from "pg";
import { config } from "./config.js";
import { checkDatabaseHealth } from "./db/postgres.js";
import { errorHandler } from "./middleware/auth.js";
import { createAuthRouter, type AuthRouterDeps } from "./routes/auth.js";
import { createBriefingRouter } from "./routes/briefing.js";
import { createExtractionRouter, type ExtractionRouterDeps } from "./routes/extraction.js";
import { createMedicationsRouter } from "./routes/medications.js";
import { createPassportRouter } from "./routes/passport.js";
import { createPrivacyRouter } from "./routes/privacy.js";
import { createVisitsRouter } from "./routes/visits.js";

export function createApp(
  pool: Pool,
  authDeps: AuthRouterDeps = {},
  extractionDeps: ExtractionRouterDeps = {}
): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigin,
      methods: ["GET", "POST", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(express.json({ limit: "256kb" }));

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use("/api", limiter);

  app.get("/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      service: "caresetu-backend",
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/health/ready", async (_req: Request, res: Response) => {
    const dbStatus = await checkDatabaseHealth(pool);
    if (!dbStatus.ok) {
      res.status(503).json({
        status: "degraded",
        service: "caresetu-backend",
        database: "unreachable",
        timestamp: new Date().toISOString(),
      });
      return;
    }

    res.json({
      status: "ready",
      service: "caresetu-backend",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/auth", createAuthRouter(pool, authDeps));
  app.use("/api/patients", createVisitsRouter(pool));
  app.use("/api/patients", createExtractionRouter(pool, extractionDeps));
  app.use("/api/patients", createBriefingRouter(pool));
  app.use("/api/patients", createMedicationsRouter(pool));
  app.use("/api/patients", createPrivacyRouter(pool));
  app.use("/api", createPassportRouter(pool));

  app.use(errorHandler);
  return app;
}
