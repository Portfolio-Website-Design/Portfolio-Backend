import { setDefaultResultOrder } from "node:dns";
import { setDefaultAutoSelectFamily } from "node:net";
import { Pool } from "pg";
import { env } from "../config/env.js";

if (process.env.NODE_ENV !== "production") {
  setDefaultResultOrder("ipv4first");
  setDefaultAutoSelectFamily(false);
}

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: env.DB_CONNECT_TIMEOUT_MS,
});
  