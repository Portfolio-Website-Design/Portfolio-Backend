import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { HttpError } from "../lib/http-error.js";

export const requireAuth: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    next(new HttpError(401, "Authentification requise"));
    return;
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload !== "object" || payload.role !== "admin" || !payload.sub) {
      throw new HttpError(403, "Accès refusé");
    }
    res.locals.userId = Number(payload.sub);
    next();
  } catch (error) {
    next(error instanceof HttpError ? error : new HttpError(401, "Session expirée ou invalide"));
  }
};
