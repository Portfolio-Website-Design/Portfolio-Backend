import "dotenv/config";
import path from "node:path";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_SECONDS: z.coerce.number().int().positive().default(28800),
  PORT: z.coerce.number().int().positive().default(4001),
  CORS_ORIGIN: z.string().min(1),
  ADMIN_EMAIL: z.string().email(),
  RESEND_API_KEY: z.string().min(1).optional(),
  MAIL_FROM: z.string().min(1).optional(),
  MAIL_TO: z.string().email().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `- ${issue.path.join(".")}: ${issue.message}`).join("\n");
  throw new Error(`Configuration invalide dans .env :\n${details}`);
}

export const env = parsed.data;
export const CORS_ORIGINS = env.CORS_ORIGIN.split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);
export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
