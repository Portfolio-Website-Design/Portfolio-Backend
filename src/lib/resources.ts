import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { z } from "zod";
import { pool } from "../db/pool.js";

export type ResourceConfig = {
  table: string;
  columns: Record<string, string>;
  readOnlyColumns?: Record<string, string>;
  schema: z.ZodObject<z.ZodRawShape>;
};

function selectList(config: ResourceConfig) {
  const columns = { ...config.columns, ...config.readOnlyColumns };
  return ["id", ...Object.entries(columns).map(([apiKey, column]) => `${column} AS ${apiKey}`)].join(", ");
}

export async function listRows(config: ResourceConfig) {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ${selectList(config)} FROM ${config.table} ORDER BY sortOrder ASC, id ASC`,
  );
  return rows;
}

export async function findRow(config: ResourceConfig, id: number) {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ${selectList(config)} FROM ${config.table} WHERE id = ? LIMIT 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function insertRow(config: ResourceConfig, data: Record<string, unknown>) {
  const keys = Object.keys(config.columns);
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO ${config.table} (${keys.map((key) => config.columns[key]).join(", ")}) VALUES ?`,
    [[keys.map((key) => data[key])]],
  );
  return result.insertId;
}

export async function updateRow(config: ResourceConfig, id: number, data: Record<string, unknown>) {
  const keys = Object.keys(config.columns);
  await pool.query<ResultSetHeader>(
    `UPDATE ${config.table} SET ${keys.map((key) => `${config.columns[key]} = ?`).join(", ")} WHERE id = ?`,
    [...keys.map((key) => data[key]), id],
  );
}

export async function deleteRow(config: ResourceConfig, id: number) {
  const [result] = await pool.query<ResultSetHeader>(`DELETE FROM ${config.table} WHERE id = ?`, [id]);
  return result.affectedRows > 0;
}
