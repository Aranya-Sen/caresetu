import type { NextFunction, Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import type { Pool } from "pg";
import { ZodError } from "zod";
import { config, JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from "../config.js";
import { MemoryServiceError } from "../services/memory.js";

export type ConsentScope =
  | "clinical_read"
  | "clinical_write"
  | "emergency_passport"
  | "full_handoff";

export interface AuthContext {
  patientId: string;
  patientCode: string;
  role: "patient" | "clinician" | "admin";
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

interface JwtPayload {
  sub: string;
  patientCode: string;
  role: "patient" | "clinician" | "admin";
}

export function signPatientToken(
  patientId: string,
  patientCode: string,
  role: "patient" | "clinician" | "admin" = "patient"
): string {
  return jwt.sign({ sub: patientId, patientCode, role }, config.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: config.jwtExpiresIn,
  });
}

export function createRequireAuth(pool: Pool): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      return next(new HttpError(401, "unauthorized", "Missing or invalid Bearer token."));
    }

    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      return next(new HttpError(401, "unauthorized", "Empty Bearer token."));
    }

    try {
      const decoded = jwt.verify(token, config.jwtSecret, {
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      }) as JwtPayload;
      if (!decoded.sub) {
        return next(new HttpError(401, "invalid_token", "Token missing subject claim."));
      }

      const { rows } = await pool.query<{
        id: string;
        patient_code: string;
        role: "patient" | "clinician" | "admin";
        is_active: boolean;
        is_deleted: boolean;
      }>(
        `SELECT u.id, u.patient_code, u.role, u.is_active, p.is_deleted
         FROM users u
         JOIN patient_profiles p ON p.id = u.id
         WHERE u.id = $1`,
        [decoded.sub]
      );

      const row = rows[0];
      if (!row || !row.is_active || row.is_deleted) {
        return next(
          new HttpError(401, "invalid_account", "Authenticated patient account is unavailable.")
        );
      }

      req.auth = {
        patientId: row.id,
        patientCode: row.patient_code,
        role: row.role,
      };
      next();
    } catch {
      next(new HttpError(401, "invalid_token", "Authentication token is invalid or expired."));
    }
  };
}

export function requirePatientOwnership(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.auth) {
    return next(new HttpError(401, "unauthorized", "Authentication required."));
  }
  const targetId = req.params.id;
  if (!targetId || targetId !== req.auth.patientId) {
    return next(
      new HttpError(403, "forbidden_cross_patient", "Access denied: cross-patient access is prohibited.")
    );
  }
  next();
}

export async function hasActiveConsent(
  pool: Pool,
  patientId: string,
  scope: ConsentScope
): Promise<boolean> {
  const { rowCount } = await pool.query(
    `SELECT id FROM patient_consents
     WHERE patient_id = $1 AND scope = $2 AND is_active = TRUE
     LIMIT 1`,
    [patientId, scope]
  );
  return (rowCount ?? 0) > 0;
}

export function createRequireConsent(pool: Pool, scope: ConsentScope): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const patientId = req.auth?.patientId;
    if (!patientId) {
      return next(new HttpError(401, "unauthorized", "Authentication required."));
    }

    try {
      const allowed = await hasActiveConsent(pool, patientId, scope);
      if (!allowed) {
        return next(
          new HttpError(
            403,
            "consent_required",
            `Patient consent for '${scope}' is currently revoked or not granted.`
          )
        );
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "validation_error",
      message: "Request validation failed.",
      issues: err.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.code,
      message: err.message,
    });
    return;
  }

  if (err instanceof MemoryServiceError) {
    res.status(err.status ?? 502).json({
      error: err.code ?? "memory_service_error",
      message: err.message,
    });
    return;
  }

  console.error("[CareSetu:Error]", err instanceof Error ? err.message : "Unknown error");
  res.status(500).json({
    error: "internal_server_error",
    message: "An unexpected server error occurred.",
  });
}
