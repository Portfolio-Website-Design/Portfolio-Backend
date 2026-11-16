import { mkdirSync } from "node:fs";
import { env, UPLOAD_DIR } from "./config/env.js";
import { createApp } from "./app.js";

mkdirSync(UPLOAD_DIR, { recursive: true });

createApp().listen(env.PORT, () => {
  console.log(`API démarrée sur http://localhost:${env.PORT}`);
});
