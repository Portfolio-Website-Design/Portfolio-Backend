import { HttpError } from "../lib/http-error.js";
import { env } from "../config/env.js";
import { pool } from "./pool.js";
import { retryDatabaseProbe } from "./retry.js";

const VERIFIED_CACHE_MS = 30_000;

let lastVerifiedAt = 0;
let pendingCheck: Promise<void> | undefined;

export function ensureDatabaseReady(): Promise<void> {
  if (Date.now() - lastVerifiedAt < VERIFIED_CACHE_MS) return Promise.resolve();
  if (pendingCheck) return pendingCheck;

  const check = retryDatabaseProbe(async () => {
    await pool.query({ sql: "SELECT 1", timeout: env.DB_CONNECT_TIMEOUT_MS });
  })
    .then(() => {
      lastVerifiedAt = Date.now();
      console.info("[DB-WAKE] Database connection verified");
    })
    .catch((error: unknown) => {
      console.error("[DB-WAKE] Database readiness probe failed", error);
      throw new HttpError(
        503,
        "La base de données est temporairement indisponible. Réessayez dans quelques instants.",
      );
    })
    .finally(() => {
      if (pendingCheck === check) pendingCheck = undefined;
    });

  pendingCheck = check;
  return check;
}
