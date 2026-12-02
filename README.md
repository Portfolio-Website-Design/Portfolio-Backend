# Backend-Port

## PostgreSQL

The backend connects to PostgreSQL through `DATABASE_URL`. Its Prisma schema and migrations are in `prisma/`; run `npm run db:migrate` to deploy committed migrations.

The original MySQL database can be copied once into an empty PostgreSQL database with `npm run db:seed`. Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` to the MySQL source, and `DATABASE_URL` to the Neon target. The transfer preserves IDs, JSON values, binary images, and sequence values. It refuses to overwrite populated PostgreSQL tables, except for the initial singleton profile row.

The SQL files in `src/db/migrations` are the legacy MySQL migrations; they are not run by the PostgreSQL backend. Keep the MySQL connection variables only where the one-time transfer needs them. The deployed backend needs `DATABASE_URL` and the other application variables, not the source MySQL settings.

## Database keep-alive

When the HTTP server starts listening, the backend runs `SELECT 1` immediately and then every four minutes through the PostgreSQL pool. Before database-backed API routes run, the backend verifies database availability; simultaneous checks share one probe. Transient connection failures are retried up to five times with increasing delays. Only the `SELECT 1` probe is retried, so application writes are never replayed.

`DB_CONNECT_TIMEOUT_MS` (default `5000`) bounds connection and readiness-probe waits. Probe errors and recovery attempts are logged with the `[DB-WAKE]` prefix.

On `SIGINT` or `SIGTERM`, the backend stops the timer, finishes handling HTTP requests, and closes the PostgreSQL pool.

To test locally, run `npm test` and start the backend with `npm run dev`. Look for `[DB-WAKE] Database connection verified` and `[KEEP-ALIVE] Database active` in the logs. Stop it with Ctrl+C and confirm the shutdown messages. In production, use `npm start` after building.
