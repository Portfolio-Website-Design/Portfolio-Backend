import bcrypt from "bcryptjs";
import { Router } from "express";
import jwt from "jsonwebtoken";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { env } from "../config/env.js";
import { pool } from "../db/pool.js";
import { HttpError } from "../lib/http-error.js";
import { requireAuth } from "../middleware/auth.js";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(1).max(200),
});

const dummyHash = bcrypt.hashSync("invalid-password", 12);

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id, email, full_name, password_hash FROM users WHERE email = ? LIMIT 1",
    [email],
  );
  const user = rows[0];
  const passwordMatches = await bcrypt.compare(password, user ? String(user.password_hash) : dummyHash);

  if (!user || !passwordMatches) {
    throw new HttpError(401, "E-mail ou mot de passe incorrect");
  }

  const token = jwt.sign({ role: "admin" }, env.JWT_SECRET, {
    subject: String(user.id),
    expiresIn: env.JWT_EXPIRES_SECONDS,
  });

  res.json({
    token,
    user: { id: Number(user.id), email: String(user.email), fullName: String(user.full_name) },
  });
});

authRouter.get("/me", requireAuth, async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id, email, full_name FROM users WHERE id = ? LIMIT 1",
    [res.locals.userId],
  );
  const user = rows[0];
  if (!user) throw new HttpError(401, "Session expirée ou invalide");

  res.json({ id: Number(user.id), email: String(user.email), fullName: String(user.full_name) });
});
