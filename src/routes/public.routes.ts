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
  const [profileRows] = await pool.query<RowDataPacket[]>("SELECT photo_url FROM profile WHERE id = 1");
  const [experiences, skills, education, projects] = await Promise.all([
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
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const project = await findRow(projectsResource, id);
  if (!project) throw new HttpError(404, "Projet introuvable");
  res.json(project);
});
