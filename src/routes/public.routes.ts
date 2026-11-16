import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../db/pool.js";
import { educationResource, experiencesResource, skillsResource } from "../lib/definitions.js";
import { listRows } from "../lib/resources.js";

export const publicRouter = Router();

publicRouter.get("/", async (_req, res) => {
  const [profileRows] = await pool.query<RowDataPacket[]>("SELECT photo_url FROM profile WHERE id = 1");
  const [experiences, skills, education] = await Promise.all([
    listRows(experiencesResource),
    listRows(skillsResource),
    listRows(educationResource),
  ]);

  res.json({
    profile: { photoUrl: profileRows[0]?.photo_url ?? null },
    experiences,
    skills,
    education,
  });
});
