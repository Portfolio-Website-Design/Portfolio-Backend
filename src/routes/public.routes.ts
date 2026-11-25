import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { cleanHeaderValue, contactNotificationHtml, contactRecipient, sendEmail } from "../lib/email.js";
import { educationResource, experiencesResource, projectsResource, skillsResource } from "../lib/definitions.js";
import { HttpError } from "../lib/http-error.js";
import { findRow, listRows } from "../lib/resources.js";

const contactSchema = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(30).optional().default(""),
  email: z.string().trim().email().max(255),
  subject: z.string().trim().max(200).optional().default(""),
  message: z.string().trim().min(1).max(5000),
});

export const publicRouter = Router();

const projectIdSchema = z.coerce.number().int().positive().max(4294967295);
const imageIdSchema = z.string().uuid().transform((id) => id.toLowerCase());
const imageUrl = (id: string) => `/api/portfolio/images/${id}`;

publicRouter.get("/profile/photo/:version", async (req, res) => {
  const version = req.params.version;
  if (!z.string().uuid().safeParse(version).success) throw new HttpError(404, "Image introuvable");
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT photo_url, photo_data, photo_mime FROM profile WHERE id = 1",
  );
  const photo = rows[0];
  if (!photo || photo.photo_url !== `/api/portfolio/profile/photo/${version}` || !photo.photo_data || !photo.photo_mime) {
    throw new HttpError(404, "Image introuvable");
  }
  res.set({ "Content-Type": String(photo.photo_mime), "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=3600, immutable" });
  res.send(photo.photo_data);
});

publicRouter.get("/images/:id", async (req, res) => {
  const id = imageIdSchema.parse(req.params.id);
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT image_data, image_mime FROM project_images WHERE id = ?", [id],
  );
  if (!rows[0]) throw new HttpError(404, "Image introuvable");
  res.set({ "Content-Type": String(rows[0].image_mime), "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=3600, immutable" });
  res.send(rows[0].image_data);
});

publicRouter.get("/projects/:id/images", async (req, res) => {
  const id = projectIdSchema.parse(req.params.id);
  const [projects] = await pool.query<RowDataPacket[]>("SELECT id FROM projects WHERE id = ?", [id]);
  if (!projects[0]) throw new HttpError(404, "Projet introuvable");
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM project_images WHERE project_id = ? ORDER BY insertion_order ASC", [id],
  );
  res.json(rows.map((row) => ({ id: String(row.id), url: imageUrl(String(row.id)) })));
});

publicRouter.post("/contact", async (req, res) => {
  const data = contactSchema.parse(req.body);

  await pool.query<ResultSetHeader>(
    "INSERT INTO contact_messages (name, phone, email, subject, message) VALUES (?, ?, ?, ?, ?)",
    [data.name, data.phone || null, data.email, data.subject || null, data.message],
  );

  const notificationSent = await sendEmail({
    to: contactRecipient(),
    replyTo: data.email,
    fromName: `${cleanHeaderValue(data.name)} (${data.email})`,
    subject: `[Portfolio] ${cleanHeaderValue(data.subject) || "Nouveau message"}`,
    text: [
      `Nom : ${data.name}`,
      `E-mail : ${data.email}`,
      `Téléphone : ${data.phone || "Non renseigné"}`,
      `Sujet : ${data.subject || "Non renseigné"}`,
      "",
      data.message,
    ].join("\n"),
    html: contactNotificationHtml(data),
  });

  res.status(201).json({ notificationSent });
});

publicRouter.get("/", async (_req, res) => {
  const [[profileRows], experiences, skills, education, projects] = await Promise.all([
    pool.query<RowDataPacket[]>("SELECT photo_url FROM profile WHERE id = 1"),
    listRows(experiencesResource),
    listRows(skillsResource),
    listRows(educationResource),
    listRows(projectsResource),
  ]);

  res.json({
    profile: { photoUrl: profileRows[0]?.photo_url ?? null },
    experiences,
    skills,
    education,
    projects,
  });
});

publicRouter.get("/projects/:id", async (req, res) => {
  const id = projectIdSchema.parse(req.params.id);
  const project = await findRow(projectsResource, id);
  if (!project) throw new HttpError(404, "Projet introuvable");
  res.json(project);
});
