import crypto from "node:crypto";
import path from "node:path";
import { rm } from "node:fs/promises";
import multer from "multer";
import { UPLOAD_DIR } from "../config/env.js";
import { HttpError } from "./http-error.js";

const extensions: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export const imageUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${extensions[file.mimetype]}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!extensions[file.mimetype]) {
      cb(new HttpError(400, "Format non supporté (JPEG, PNG ou WebP)"));
      return;
    }
    cb(null, true);
  },
});

export async function removeUploadedFile(photoUrl: string | null) {
  if (!photoUrl?.startsWith("/uploads/")) return;
  const filePath = path.resolve(UPLOAD_DIR, path.basename(photoUrl));
  if (path.dirname(filePath) !== UPLOAD_DIR) return;
  await rm(filePath, { force: true });
}
