import { mkdirSync } from "node:fs";
import { env, UPLOAD_DIR } from "./config/env.js";
import { startDatabaseKeepAlive, stopDatabaseKeepAlive } from "./db/keep-alive.js";
import { pool } from "./db/pool.js";
import { createApp } from "./app.js";

mkdirSync(UPLOAD_DIR, { recursive: true });

const server = createApp().listen(env.PORT, () => {
  console.log(`API démarrée sur http://localhost:${env.PORT}`);
  startDatabaseKeepAlive();
});

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`[SERVER] ${signal} received; shutting down`);
  stopDatabaseKeepAlive();

  server.close((error) => {
    if (error) {
      console.error("[SERVER] HTTP shutdown error:", error);
      process.exitCode = 1;
    }

    void pool.end().then(
      () => console.log("[SERVER] PostgreSQL pool closed"),
      (poolError) => {
        console.error("[SERVER] PostgreSQL pool shutdown error:", poolError);
        process.exitCode = 1;
      },
    );
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
