# Backend-Port

## Database keep-alive

When the HTTP server starts listening, the backend runs `SELECT 1` immediately and then every four minutes through the existing MySQL pool. Before database-backed API routes run, the backend verifies database availability; simultaneous checks share one probe. Transient connection failures are retried up to five times with increasing delays. Only the `SELECT 1` probe is retried, so application writes are never replayed.

The pool removes fatal connections and creates replacements for later queries; it does not automatically retry the failed query. `DB_CONNECT_TIMEOUT_MS` (default `5000`) bounds connection and readiness-probe waits. Probe errors and recovery attempts are logged with the `[DB-WAKE]` prefix.

On `SIGINT` or `SIGTERM`, the backend stops the timer, finishes handling HTTP requests, and closes the MySQL pool.

To test locally, run `npm test` and start the backend with `npm run dev`. Look for `[DB-WAKE] Database connection verified` and `[KEEP-ALIVE] Database active` in the logs. Stop it with Ctrl+C and confirm the shutdown messages. In production, use the existing `npm start` script after building; the hosting platform must keep the backend process running for the keep-alive to run.
