import { mkdirSync } from "node:fs";
import { env, UPLOAD_DIR } from "./config/env.js";
import { pool } from "./db/pool.js";
import { createApp } from "./app.js";

mkdirSync(UPLOAD_DIR, { recursive: true });

createApp().listen(env.PORT, () => {
  console.log(`API démarrée sur http://localhost:${env.PORT}`);
});

let pingInProgress = false;
const pingDatabase = async () => {
  if (pingInProgress) return;

  pingInProgress = true;
  try {
    await pool.query("SELECT 1");
  } catch (error) {
    console.error("Ping automatique MySQL échoué", error);
  } finally {
    pingInProgress = false;
  }
};

void pingDatabase();
setInterval(() => {
  void pingDatabase();
}, 1000).unref();
