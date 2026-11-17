import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../db/pool.js";
import { z } from "zod";
import { cleanHeaderValue, contactRecipient, sendEmail } from "../lib/email.js";
import { HttpError } from "../lib/http-error.js";
import { educationResource, experiencesResource, projectsResource, skillsResource } from "../lib/definitions.js";
import { findRow } from "../lib/resources.js";
import { imageUpload, removeUploadedFile } from "../lib/upload.js";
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
       (SELECT COUNT(*) FROM education) AS education,
       (SELECT COUNT(*) FROM projects) AS projects`,
  );
  res.json({
    counts: {
      experiences: Number(rows[0]?.experiences ?? 0),
      skills: Number(rows[0]?.skills ?? 0),
      education: Number(rows[0]?.education ?? 0),
      projects: Number(rows[0]?.projects ?? 0),
    },
    photoUrl: await currentPhotoUrl(),
  });
});

adminRouter.get("/profile", async (_req, res) => {
  res.json({ photoUrl: await currentPhotoUrl() });
});

adminRouter.put("/profile/photo", imageUpload.single("photo"), async (req, res) => {
  if (!req.file) throw new HttpError(400, "Aucune image fournie");

  const newPhotoUrl = `/uploads/${req.file.filename}`;
  const previousPhotoUrl = await currentPhotoUrl();
  await pool.query("UPDATE profile SET photo_url = ? WHERE id = 1", [newPhotoUrl]);
  await removeUploadedFile(previousPhotoUrl);

  res.json({ photoUrl: newPhotoUrl });
});

adminRouter.put("/projects/:id/image", imageUpload.single("image"), async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  if (!req.file) throw new HttpError(400, "Aucune image fournie");

  const project = await findRow(projectsResource, id);
  const newImageUrl = `/uploads/${req.file.filename}`;
  if (!project) {
    await removeUploadedFile(newImageUrl);
    throw new HttpError(404, "Élément introuvable");
  }

  await pool.query("UPDATE projects SET image_url = ? WHERE id = ?", [newImageUrl, id]);
  await removeUploadedFile(project.imageUrl as string | null);

  res.json(await findRow(projectsResource, id));
});

adminRouter.get("/messages", async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, name, phone, email, subject, message,
       created_at AS createdAt, replied_at AS repliedAt
     FROM contact_messages
     ORDER BY created_at DESC, id DESC`,
  );
  res.json(rows);
});

adminRouter.post("/messages/:id/reply", async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const { body } = z.object({ body: z.string().trim().min(1).max(5000) }).parse(req.body);

  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT email, subject FROM contact_messages WHERE id = ? LIMIT 1",
    [id],
  );
  const message = rows[0];
  if (!message) throw new HttpError(404, "Message introuvable");

  const subject = cleanHeaderValue(String(message.subject ?? ""));
  const sent = await sendEmail({
    to: String(message.email),
    replyTo: contactRecipient(),
    subject: `Re: ${subject || "Votre message"}`,
    text: body,
  });
  if (!sent) throw new HttpError(502, "Impossible d'envoyer la réponse");

  await pool.query("UPDATE contact_messages SET replied_at = NOW() WHERE id = ?", [id]);
  res.json({ ok: true });
});

adminRouter.delete("/messages/:id", async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const [result] = await pool.query<ResultSetHeader>("DELETE FROM contact_messages WHERE id = ?", [id]);
  if (result.affectedRows === 0) throw new HttpError(404, "Message introuvable");
  res.json({ ok: true });
});

adminRouter.use("/experiences", createCrudRouter(experiencesResource, "Cette expérience existe déjà"));
adminRouter.use("/skills", createCrudRouter(skillsResource, "Cette compétence existe déjà dans cette catégorie"));
adminRouter.use("/education", createCrudRouter(educationResource, "Cette formation existe déjà"));
adminRouter.use(
  "/projects",
  createCrudRouter(projectsResource, "Ce projet existe déjà", (row) => removeUploadedFile(row.imageUrl as string | null)),
);
