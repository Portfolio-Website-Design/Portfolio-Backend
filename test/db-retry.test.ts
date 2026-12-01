import assert from "node:assert/strict";
import { test } from "node:test";
import { retryDatabaseProbe } from "../src/db/retry.js";

test("accepts a successful database probe without retrying", async () => {
  let attempts = 0;

  const result = await retryDatabaseProbe(async () => {
    attempts += 1;
    return "ready";
  });

  assert.equal(result, "ready");
  assert.equal(attempts, 1);
});

test("retries transient connection errors until the database is ready", async () => {
  let attempts = 0;

  const result = await retryDatabaseProbe(async () => {
    attempts += 1;
    if (attempts < 3) {
      const error = new Error("Connection refused") as NodeJS.ErrnoException;
      error.code = "ECONNREFUSED";
      throw error;
    }
    return "ready";
  });

  assert.equal(result, "ready");
  assert.equal(attempts, 3);
});

test("does not retry non-transient database errors", async () => {
  let attempts = 0;

  await assert.rejects(
    retryDatabaseProbe(async () => {
      attempts += 1;
      const error = new Error("Invalid credentials") as NodeJS.ErrnoException;
      error.code = "ER_ACCESS_DENIED_ERROR";
      throw error;
    }),
    /Invalid credentials/,
  );

  assert.equal(attempts, 1);
});
