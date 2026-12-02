import { Pool } from "pg";
import { env } from "../config/env.js";

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: env.DB_CONNECT_TIMEOUT_MS,
  max: 10,
});
