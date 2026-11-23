import path from "node:path";
import { rm } from "node:fs/promises";
import multer from "multer";
import { UPLOAD_DIR } from "../config/env.js";
import { HttpError } from "./http-error.js";

const supportedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

// Match the declared MIME type to the actual file signature before saving it.
export function isValidImageSignature(data: Buffer, mime: string): boolean {
  if (mime === "image/jpeg") {
    return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  }
  if (mime === "image/png") {
    return data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mime === "image/webp") {
    return data.length >= 12 && data.subarray(0, 4).equals(Buffer.from("RIFF")) && data.subarray(8, 12).equals(Buffer.from("WEBP"));
  }
  return false;
}

export function validateUploadedImage(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file) throw new HttpError(400, "Aucune image fournie");
  if (!isValidImageSignature(file.buffer, file.mimetype)) {
    throw new HttpError(400, "Contenu de l'image invalide (JPEG, PNG ou WebP)");
  }
  return file;
}

const imageFileFilter: multer.Options["fileFilter"] = (_req, file, cb) => {
  if (!supportedMimeTypes.has(file.mimetype)) {
    cb(new HttpError(400, "Format non supporté (JPEG, PNG ou WebP)"));
    return;
  }
  cb(null, true);
};

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: imageFileFilter,
});

export const imageUploadMany = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: imageFileFilter,
});

export async function removeUploadedFile(photoUrl: string | null) {
  if (!photoUrl || !/^\/uploads\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(photoUrl)) return;
  const filePath = path.resolve(UPLOAD_DIR, path.basename(photoUrl));
  if (path.dirname(filePath) !== UPLOAD_DIR) return;
  await rm(filePath, { force: true });
}
