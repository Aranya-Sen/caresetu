import "dotenv/config";
import path from "node:path";

export const JWT_ALGORITHM = "HS256" as const;
export const JWT_ISSUER = "caresetu-api";
export const JWT_AUDIENCE = "caresetu-client";

export function resolveJwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.JWT_SECRET?.trim();
  const isProd = env.NODE_ENV === "production";

  if (configured && configured.length >= (isProd ? 32 : 16)) {
    return configured;
  }
  if (isProd) {
    throw new Error(
      "JWT_SECRET must be set to a cryptographically secure secret (at least 32 characters) in production."
    );
  }
  return "caresetu-local-dev-jwt-secret-change-in-prod";
}

export const config = {
  port: Number(process.env.PORT) || 5000,
  databaseUrl: process.env.DATABASE_URL?.trim() || "",
  supabaseCaCertPath:
    process.env.SUPABASE_CA_CERT_PATH?.trim() ||
    path.resolve(process.cwd(), "certs", "prod-ca-2021.crt"),
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: "2h" as const,
  corsOrigin: process.env.CORS_ORIGIN?.trim() || "http://localhost:5173",
  duplicateTestWindowDays: Number(process.env.DUPLICATE_TEST_WINDOW_DAYS) || 14,
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || "",
  googleRedirectUri:
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    "http://localhost:5000/api/auth/google/callback",
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || "",
  geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
};
