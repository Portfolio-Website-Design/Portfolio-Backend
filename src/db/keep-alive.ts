import { ensureDatabaseReady } from "./availability.js";

const KEEP_ALIVE_INTERVAL_MS = 4 * 60 * 1000;

let keepAliveTimer: ReturnType<typeof setInterval> | undefined;
let pingInProgress = false;

async function keepDatabaseAlive(): Promise<void> {
  if (pingInProgress) return;

  pingInProgress = true;
  try {
    await ensureDatabaseReady();
    console.log("[KEEP-ALIVE] Database active");
  } catch (error) {
    console.error("[KEEP-ALIVE] Database connection error:", error);
  } finally {
    pingInProgress = false;
  }
}

export function startDatabaseKeepAlive(): void {
  if (keepAliveTimer) return;

  void keepDatabaseAlive();
  keepAliveTimer = setInterval(() => {
    void keepDatabaseAlive();
  }, KEEP_ALIVE_INTERVAL_MS);
  keepAliveTimer.unref();
  console.log("[KEEP-ALIVE] Started (every 4 minutes)");
}

export function stopDatabaseKeepAlive(): void {
  if (!keepAliveTimer) return;

  clearInterval(keepAliveTimer);
  keepAliveTimer = undefined;
  console.log("[KEEP-ALIVE] Stopped");
}
