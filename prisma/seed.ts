import "dotenv/config";
import mysql, { type Connection, type RowDataPacket } from "mysql2/promise";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";

const configSchema = z.object({
  DATABASE_URL: z.string().url(),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  DB_NAME: z.string().min(1),
});

const configResult = configSchema.safeParse(process.env);
if (!configResult.success) {
  const details = configResult.error.issues
    .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new Error(`Configuration invalide pour le transfert MySQL vers PostgreSQL :\n${details}`);
}

const config = configResult.data;
const targetUrl = new URL(config.DATABASE_URL);
if (targetUrl.protocol !== "postgresql:" && targetUrl.protocol !== "postgres:") {
  throw new Error("DATABASE_URL doit pointer vers une base PostgreSQL.");
}

type TableDefinition = {
  name: string;
  columns: string[];
  sequenceColumn?: string;
};

const tables: TableDefinition[] = [
  {
    name: "users",
    columns: ["id", "email", "password_hash", "full_name", "role", "created_at", "updated_at"],
    sequenceColumn: "id",
  },
  {
    name: "profile",
    columns: ["id", "photo_url", "photo_data", "photo_mime", "updated_at"],
  },
  {
    name: "experiences",
    columns: ["id", "company", "role", "description", "period", "sort_order", "created_at", "updated_at"],
    sequenceColumn: "id",
  },
  {
    name: "skills",
    columns: ["id", "name", "category", "sort_order", "created_at", "updated_at"],
    sequenceColumn: "id",
  },
  {
    name: "education",
    columns: ["id", "degree", "school", "description", "period", "sort_order", "created_at", "updated_at"],
    sequenceColumn: "id",
  },
  {
    name: "projects",
    columns: [
      "id", "title", "description", "objectives", "stack", "features", "details",
      "github_url", "live_url", "image_url", "sort_order",
    ],
    sequenceColumn: "id",
  },
  {
    name: "contact_messages",
    columns: ["id", "name", "phone", "email", "subject", "message", "created_at", "replied_at"],
    sequenceColumn: "id",
  },
  {
    name: "project_images",
    columns: ["id", "project_id", "image_data", "image_mime", "insertion_order", "created_at"],
    sequenceColumn: "insertion_order",
  },
  {
    name: "schema_migrations",
    columns: ["name", "applied_at"],
  },
];

const jsonColumns = new Set(["stack", "features", "details"]);

function getSortColumn(table: TableDefinition) {
  if (table.name === "schema_migrations") return "name";
  if (table.name === "project_images") return "insertion_order";
  return "id";
}

async function assertTargetIsReady(client: PoolClient) {
  for (const table of tables) {
    const result = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "${table.name}"`,
    );
    const count = Number(result.rows[0]?.count ?? 0);

    if (table.name === "profile") {
      const profileRows = await client.query<{ id: number }>('SELECT "id" FROM "profile"');
      if (count > 1 || profileRows.rows.some((row) => Number(row.id) !== 1)) {
        throw new Error('La table PostgreSQL "profile" contient des données inattendues.');
      }
    } else if (count > 0) {
      throw new Error(
        `La table PostgreSQL "${table.name}" n'est pas vide (${count} ligne(s)); transfert annulé pour éviter un écrasement.`,
      );
    }
  }
}

async function assertNoOrphanProjectImages(source: Connection) {
  const [rows] = await source.query<RowDataPacket[]>(`
    SELECT COUNT(*) AS orphan_count
    FROM project_images AS images
    LEFT JOIN projects ON projects.id = images.project_id
    WHERE projects.id IS NULL
  `);
  const orphanCount = Number(rows[0]?.orphan_count ?? 0);
  if (orphanCount > 0) {
    throw new Error(
      `${orphanCount} image(s) de projet sans projet associé dans MySQL; transfert annulé.`,
    );
  }
}

async function transferTable(
  source: Connection,
  target: PoolClient,
  table: TableDefinition,
) {
  const columns = table.columns
    .map((column) => jsonColumns.has(column)
      ? `CAST(\`${column}\` AS CHAR) AS \`${column}\``
      : `\`${column}\``)
    .join(", ");
  const sortColumn = getSortColumn(table);
  const [rows] = await source.query<RowDataPacket[]>(
    `SELECT ${columns} FROM \`${table.name}\` ORDER BY \`${sortColumn}\``,
  );
  const targetColumns = table.columns.map((column) => `"${column}"`).join(", ");
  const placeholders = table.columns.map((_, index) => `$${index + 1}`).join(", ");
  const profileUpdate = table.name === "profile"
    ? ` ON CONFLICT ("id") DO UPDATE SET ${
      table.columns
        .filter((column) => column !== "id")
        .map((column) => `"${column}" = EXCLUDED."${column}"`)
        .join(", ")
    }`
    : "";
  const insertSql =
    `INSERT INTO "${table.name}" (${targetColumns}) VALUES (${placeholders})${profileUpdate}`;

  for (const row of rows) {
    await target.query(insertSql, table.columns.map((column) => row[column]));
  }

  if (table.sequenceColumn) {
    const sequenceResult = await target.query<{ sequence_name: string | null }>(
      "SELECT pg_get_serial_sequence($1, $2) AS sequence_name",
      [table.name, table.sequenceColumn],
    );
    const sequenceName = sequenceResult.rows[0]?.sequence_name;
    if (!sequenceName) {
      throw new Error(`Impossible de trouver la séquence PostgreSQL pour ${table.name}.${table.sequenceColumn}.`);
    }
    await target.query(
      `SELECT setval($1, COALESCE(MAX("${table.sequenceColumn}"), 1), COUNT(*) > 0) FROM "${table.name}"`,
      [sequenceName],
    );
  }

  console.log(`${table.name} : ${rows.length} ligne(s) transférée(s)`);
}

async function transferMySqlData() {
  const source = await mysql.createConnection({
    host: config.DB_HOST,
    port: config.DB_PORT,
    connectTimeout: config.DB_CONNECT_TIMEOUT_MS,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    ssl: {},
    supportBigNumbers: true,
    bigNumberStrings: true,
  });
  const targetPool = new Pool({
    connectionString: config.DATABASE_URL,
    connectionTimeoutMillis: config.DB_CONNECT_TIMEOUT_MS,
    max: 1,
  });

  let target: PoolClient | undefined;
  let sourceTransactionOpen = false;
  let targetTransactionOpen = false;

  try {
    target = await targetPool.connect();
    await source.beginTransaction();
    sourceTransactionOpen = true;
    await target.query("BEGIN");
    targetTransactionOpen = true;

    await assertNoOrphanProjectImages(source);
    await assertTargetIsReady(target);
    for (const table of tables) {
      await transferTable(source, target, table);
    }

    await source.commit();
    sourceTransactionOpen = false;
    await target.query("COMMIT");
    targetTransactionOpen = false;
    console.log(`Transfert terminé vers PostgreSQL (${targetUrl.hostname}).`);
  } finally {
    if (targetTransactionOpen && target) await target.query("ROLLBACK");
    if (sourceTransactionOpen) await source.rollback();
    target?.release();
    await source.end();
    await targetPool.end();
  }
}

transferMySqlData().catch((error: unknown) => {
  console.error("Échec du transfert MySQL vers PostgreSQL :", error);
  process.exitCode = 1;
});
