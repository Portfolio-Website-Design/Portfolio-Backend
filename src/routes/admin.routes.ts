import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../db/pool.js";
import { HttpError } from "../lib/http-error.js";
import { educationResource, experiencesResource, skillsResource } from "../lib/definitions.js";
import { photoUpload, removeUploadedFile } from "../lib/upload.js";
import { createCrudRouter } from "./crud.routes.js";

export const adminRouter = Router();

async function currentPhotoUrl() {
  const [rows] = await pool.query<RowDataPacket[]>("SELECT photo_url FROM profile WHERE id = 1");
  return (rows[0]?.photo_url as string | null) ?? null;
}

adminRouter.get("/dashboard", async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       (SELECT COUNT(*) FROM experiences) AS experiences,
       (SELECT COUNT(*) FROM skills) AS skills,
       (SELECT COUNT(*) FROM education) AS education`,
  );
  res.json({
    counts: {
      experiences: Number(rows[0]?.experiences ?? 0),
      skills: Number(rows[0]?.skills ?? 0),
      education: Number(rows[0]?.education ?? 0),
    },
    photoUrl: await currentPhotoUrl(),
  });
});

adminRouter.get("/profile", async (_req, res) => {
  res.json({ photoUrl: await currentPhotoUrl() });
});

adminRouter.put("/profile/photo", photoUpload.single("photo"), async (req, res) => {
  if (!req.file) throw new HttpError(400, "Aucune image fournie");

  const newPhotoUrl = `/uploads/${req.file.filename}`;
  const previousPhotoUrl = await currentPhotoUrl();
  await pool.query("UPDATE profile SET photo_url = ? WHERE id = 1", [newPhotoUrl]);
  await removeUploadedFile(previousPhotoUrl);

  res.json({ photoUrl: newPhotoUrl });
});

adminRouter.use("/experiences", createCrudRouter(experiencesResource, "Cette expérience existe déjà"));
adminRouter.use("/skills", createCrudRouter(skillsResource, "Cette compétence existe déjà dans cette catégorie"));
adminRouter.use("/education", createCrudRouter(educationResource, "Cette formation existe déjà"));
