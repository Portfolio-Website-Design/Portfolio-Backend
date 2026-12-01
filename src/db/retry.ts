const MAX_ATTEMPTS = 5;
const RETRY_DELAYS_MS = [500, 1000, 2000, 4000] as const;

const RETRYABLE_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
  "PROTOCOL_CONNECTION_LOST",
  "PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR",
  "PROTOCOL_ENQUEUE_AFTER_QUIT",
  "PROTOCOL_SEQUENCE_TIMEOUT",
  "ER_SERVER_SHUTDOWN",
  "ER_SERVER_GONE_ERROR",
  "ER_SERVER_LOST",
]);

function getErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  return typeof error.code === "string" ? error.code : undefined;
}

export async function retryDatabaseProbe<T>(probe: () => Promise<T>): Promise<T> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const result = await probe();
      if (attempt > 1) {
        console.info(`[DB-WAKE] Database connection restored on attempt ${attempt}/${MAX_ATTEMPTS}`);
      }
      return result;
    } catch (error) {
      const code = getErrorCode(error);
      if (!code || !RETRYABLE_ERROR_CODES.has(code) || attempt === MAX_ATTEMPTS) {
        throw error;
      }

      const delayMs = RETRY_DELAYS_MS[attempt - 1];
      console.warn(
        `[DB-WAKE] Connection attempt ${attempt}/${MAX_ATTEMPTS} failed (${code}); retrying in ${delayMs}ms`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw new Error("[DB-WAKE] Connection retry loop exited unexpectedly");
}
