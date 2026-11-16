import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import type { ResourceConfig } from "../lib/resources.js";
import { deleteRow, findRow, insertRow, listRows, updateRow } from "../lib/resources.js";

const idSchema = z.coerce.number().int().positive();

function isDuplicateEntry(error: unknown) {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "ER_DUP_ENTRY";
}

export function createCrudRouter(config: ResourceConfig, duplicateMessage: string) {
  const router = Router();

  router.get("/", async (_req, res) => {
    res.json(await listRows(config));
  });

  router.post("/", async (req, res) => {
    const data = config.schema.parse(req.body);
    try {
      const id = await insertRow(config, data);
      res.status(201).json(await findRow(config, id));
    } catch (error) {
      if (isDuplicateEntry(error)) throw new HttpError(409, duplicateMessage);
      throw error;
    }
  });

  router.put("/:id", async (req, res) => {
    const id = idSchema.parse(req.params.id);
    const data = config.schema.parse(req.body);
    if (!(await findRow(config, id))) throw new HttpError(404, "Élément introuvable");
    try {
      await updateRow(config, id, data);
    } catch (error) {
      if (isDuplicateEntry(error)) throw new HttpError(409, duplicateMessage);
      throw error;
    }
    res.json(await findRow(config, id));
  });

  router.delete("/:id", async (req, res) => {
    const id = idSchema.parse(req.params.id);
    if (!(await deleteRow(config, id))) throw new HttpError(404, "Élément introuvable");
    res.status(204).end();
  });

  return router;
}
