import cors from "cors";
import express from "express";
import type { RequestHandler } from "express";
import { CORS_ORIGINS, UPLOAD_DIR } from "./config/env.js";
import { ensureDatabaseReady } from "./db/availability.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { adminRouter } from "./routes/admin.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { publicRouter } from "./routes/public.routes.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");

  const databaseReady: RequestHandler = async (_req, _res, next) => {
    await ensureDatabaseReady();
    next();
  };

  const allowedOrigins = new Set([
    ...CORS_ORIGINS,
    "https://theophile-developpeur-full-stack.vercel.app",
  ]);
  if (process.env.NODE_ENV !== "production") {
    allowedOrigins.add("http://localhost:8080");
  }

  app.use(cors({
    origin: [...allowedOrigins],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }));
  app.use(express.json({ limit: "100kb" }));
  app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "7d", dotfiles: "deny", index: false }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.get("/api/health/db", async (_req, res) => {
    try {
      await ensureDatabaseReady();
      res.json({ status: "ok", database: "connected" });
    } catch (error) {
      console.error("Health DB", error);
      res.status(503).json({ status: "error", database: "unreachable" });
    }
  });
  app.use("/api/auth", databaseReady, authRouter);
  app.use("/api/portfolio", databaseReady, publicRouter);
  app.use("/api/admin", requireAuth, databaseReady, adminRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
