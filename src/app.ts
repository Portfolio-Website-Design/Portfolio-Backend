import cors from "cors";
import express from "express";
import { CORS_ORIGINS, UPLOAD_DIR } from "./config/env.js";
import { pool } from "./db/pool.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { adminRouter } from "./routes/admin.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { publicRouter } from "./routes/public.routes.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");

app.use(cors({
  origin: [
    "https://theophile-developpeur-full-stack.vercel.app"
  ],
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true
}));
  app.use(express.json({ limit: "100kb" }));
  app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "7d", dotfiles: "deny", index: false }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.get("/api/health/db", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok", database: "connected" });
    } catch (error) {
      console.error("Health DB", error);
      res.status(503).json({ status: "error", database: "unreachable" });
    }
  });
  app.use("/api/auth", authRouter);
  app.use("/api/portfolio", publicRouter);
  app.use("/api/admin", requireAuth, adminRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
