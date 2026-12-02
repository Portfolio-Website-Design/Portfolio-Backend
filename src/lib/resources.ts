import type { z } from "zod";
import { pool } from "../db/pool.js";

export type ResourceConfig = {
  table: string;
  columns: Record<string, string>;
  readOnlyColumns?: Record<string, string>;
  updatedAtColumn?: string;
  schema: z.ZodObject<z.ZodRawShape>;
};

function selectList(config: ResourceConfig) {
  const columns = { ...config.columns, ...config.readOnlyColumns };
  return [
    '"id"',
    ...Object.entries(columns).map(([apiKey, column]) => `"${column}" AS "${apiKey}"`),
  ].join(", ");
}

export async function listRows(config: ResourceConfig) {
  const { rows } = await pool.query(
    `SELECT ${selectList(config)} FROM "${config.table}" ORDER BY "sortOrder" ASC, "id" ASC`,
  );
  return rows;
}

export async function findRow(config: ResourceConfig, id: number) {
  const { rows } = await pool.query(
    `SELECT ${selectList(config)} FROM "${config.table}" WHERE "id" = $1 LIMIT 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function insertRow(config: ResourceConfig, data: Record<string, unknown>) {
  const keys = Object.keys(config.columns);
  const columns = keys.map((key) => `"${config.columns[key]}"`).join(", ");
  const placeholders = keys.map((_, index) => `$${index + 1}`).join(", ");
  const { rows } = await pool.query(
    `INSERT INTO "${config.table}" (${columns}) VALUES (${placeholders}) RETURNING "id"`,
    keys.map((key) => data[key]),
  );
  return Number(rows[0]?.id);
}

export async function updateRow(config: ResourceConfig, id: number, data: Record<string, unknown>) {
  const keys = Object.keys(config.columns);
  const assignments = keys.map((key, index) => `"${config.columns[key]}" = $${index + 1}`);
  if (config.updatedAtColumn) {
    assignments.push(`"${config.updatedAtColumn}" = CURRENT_TIMESTAMP`);
  }
  await pool.query(
    `UPDATE "${config.table}" SET ${assignments.join(", ")} WHERE "id" = $${keys.length + 1}`,
    [...keys.map((key) => data[key]), id],
  );
}

export async function deleteRow(config: ResourceConfig, id: number) {
  const result = await pool.query(`DELETE FROM "${config.table}" WHERE "id" = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}
