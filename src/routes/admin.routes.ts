import { randomUUID } from "node:crypto";
import { Router } from "express";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../db/pool.js";
import { z } from "zod";
import { cleanHeaderValue, contactRecipient, sendEmail } from "../lib/email.js";
import { HttpError } from "../lib/http-error.js";
import { educationResource, experiencesResource, projectsResource, skillsResource } from "../lib/definitions.js";
import { findRow } from "../lib/resources.js";
import { imageUpload, imageUploadMany, removeUploadedFile, validateUploadedImage } from "../lib/upload.js";
import { createCrudRouter } from "./crud.routes.js";

export const adminRouter = Router();

const projectIdSchema = z.coerce.number().int().positive().max(4294967295);
const imageIdSchema = z.string().uuid().transform((id) => id.toLowerCase());
const imageUrl = (id: string) => `/api/portfolio/images/${id}`;

async function inTransaction<T>(work: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function removeLegacyFile(url: string | null) {
  try {
    await removeUploadedFile(url);
  } catch (error) {
    // The database has already committed. Do not report the successful write as failed.
    console.error("Impossible de supprimer l'ancien fichier", error);
  }
}

async function lockProject(connection: PoolConnection, id: number) {
  const [rows] = await connection.query<RowDataPacket[]>(
    "SELECT image_url FROM projects WHERE id = ? FOR UPDATE", [id],
  );
  if (!rows[0]) throw new HttpError(404, "Projet introuvable");
  return (rows[0].image_url as string | null) ?? null;
}

async function addProjectImages(projectId: number, files: Express.Multer.File[]) {
  const images = files.map((file) => ({ file, id: randomUUID() }));
  await inTransaction(async (connection) => {
    const cover = await lockProject(connection, projectId);
    for (const { file, id } of images) {
      await connection.query(
        "INSERT INTO project_images (id, project_id, image_data, image_mime) VALUES (?, ?, ?, ?)",
        [id, projectId, file.buffer, file.mimetype],
      );
    }
    if (!cover && images[0]) {
      await connection.query("UPDATE projects SET image_url = ? WHERE id = ?", [imageUrl(images[0].id), projectId]);
    }
  });
  return images.map(({ id }) => ({ id, url: imageUrl(id) }));
}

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
  const file = validateUploadedImage(req.file);
  const photoUrl = `/api/portfolio/profile/photo/${randomUUID()}`;
  const previousPhotoUrl = await inTransaction(async (connection) => {
    const [rows] = await connection.query<RowDataPacket[]>("SELECT photo_url FROM profile WHERE id = 1 FOR UPDATE");
    await connection.query(
      `INSERT INTO profile (id, photo_url, photo_data, photo_mime) VALUES (1, ?, ?, ?)
       ON DUPLICATE KEY UPDATE photo_url = VALUES(photo_url), photo_data = VALUES(photo_data), photo_mime = VALUES(photo_mime)`,
      [photoUrl, file.buffer, file.mimetype],
    );
    return (rows[0]?.photo_url as string | null) ?? null;
  });
  await removeLegacyFile(previousPhotoUrl);
  res.json({ photoUrl });
});

adminRouter.post("/projects/:id/images", imageUploadMany.array("images"), async (req, res) => {
  const id = projectIdSchema.parse(req.params.id);
  const files = Array.isArray(req.files) ? req.files : [];
  if (files.length === 0) throw new HttpError(400, "Aucune image fournie");
  files.forEach((file) => validateUploadedImage(file));
  res.status(201).json(await addProjectImages(id, files));
});

adminRouter.put("/projects/:id/cover/:imageId", async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const id = imageIdSchema.parse(req.params.imageId);
  await inTransaction(async (connection) => {
    await lockProject(connection, projectId);
    const [rows] = await connection.query<RowDataPacket[]>(
      "SELECT id FROM project_images WHERE id = ? AND project_id = ?", [id, projectId],
    );
    if (!rows[0]) throw new HttpError(404, "Image introuvable");
    await connection.query("UPDATE projects SET image_url = ? WHERE id = ?", [imageUrl(id), projectId]);
  });
  res.json(await findRow(projectsResource, projectId));
});

adminRouter.delete("/projects/:id/images/:imageId", async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const id = imageIdSchema.parse(req.params.imageId);
  await inTransaction(async (connection) => {
    const cover = await lockProject(connection, projectId);
    const [result] = await connection.query<ResultSetHeader>(
      "DELETE FROM project_images WHERE id = ? AND project_id = ?", [id, projectId],
    );
    if (!result.affectedRows) throw new HttpError(404, "Image introuvable");
    if (cover === imageUrl(id)) {
      const [rows] = await connection.query<RowDataPacket[]>(
        "SELECT id FROM project_images WHERE project_id = ? ORDER BY insertion_order ASC LIMIT 1", [projectId],
      );
      await connection.query("UPDATE projects SET image_url = ? WHERE id = ?", [
        rows[0] ? imageUrl(String(rows[0].id)) : null, projectId,
      ]);
    }
  });
  res.status(204).end();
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
  createCrudRouter(projectsResource, "Ce projet existe déjà", async (row) => {
    await pool.query("DELETE FROM project_images WHERE project_id = ?", [row.id]);
    await removeLegacyFile(row.imageUrl as string | null);
  }),
);
