import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { runPlaygroundTask } from "../../src/agon/playground.ts";
import { PostgresPlaygroundRunStore } from "../../src/agon/playground-store.ts";
import { createAgonTestDatabase, type AgonTestDatabase } from "./database-test-helper.ts";

let database: AgonTestDatabase;
let store: PostgresPlaygroundRunStore;

before(async () => {
  database = await createAgonTestDatabase("playground_runs");
  store = new PostgresPlaygroundRunStore(database.pool);
});

after(async () => database.close());

test("persists a completed run and rejects a changed idempotent payload", async () => {
  const options = {
    actorAddress: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    idempotencyKey: "playground-repository-1",
    scope: { listingReference: "5042002:0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb:7", listingVersion: "1" },
    store,
  };
  const first = await runPlaygroundTask({ category: "development", taskId: "selector-guard" }, options);
  const retry = await runPlaygroundTask({ category: "development", taskId: "selector-guard" }, options);
  assert.equal(retry.replayed, true);
  assert.equal(retry.runId, first.runId);

  await assert.rejects(
    () => runPlaygroundTask({ category: "development", taskId: "selector-guard", input: { to: "0x0000000000000000000000000000000000000009" } }, options),
    /different evaluation inputs/,
  );

  const row = await database.pool.query<{ state: string; result_present: boolean }>(
    "select state, result is not null as result_present from agon_playground_runs where run_id = $1",
    [first.runId],
  );
  assert.deepEqual(row.rows[0], { state: "completed", result_present: true });
});

test("closes a stale running row before replaying it", async () => {
  const actorAddress = "0xcccccccccccccccccccccccccccccccccccccccc";
  const idempotencyKey = "playground-repository-stale";
  const first = await store.beginRun({
    runId: randomUUID(),
    requestId: randomUUID(),
    actorAddress,
    idempotencyKey,
    category: "development",
    taskId: "selector-guard",
    inputHash: "0xdddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    input: { to: "0x0000000000000000000000000000000000001234" },
    scope: null,
  });
  await database.pool.query("update agon_playground_runs set lease_expires_at = now() - interval '1 second' where run_id = $1", [first.run.runId]);
  const retry = await store.beginRun({
    runId: randomUUID(),
    requestId: randomUUID(),
    actorAddress,
    idempotencyKey,
    category: "development",
    taskId: "selector-guard",
    inputHash: first.run.inputHash,
    input: first.run.input,
    scope: null,
  });
  assert.equal(retry.replayed, true);
  assert.equal(retry.run.state, "failed");
  assert.equal(retry.run.errorCode, "worker_timeout");
});

test("a database made before the General test accepts its runs after the schema is applied again", async () => {
  const run = (key: string) => runPlaygroundTask({ category: "general", taskId: "quote-totals", input: {} }, {
    actorAddress: `0x${"ee".repeat(20)}`, idempotencyKey: key, store,
    execute: async () => ({ agent: { id: "a", name: "Quote compare", version: "1", capabilities: [] }, output: {}, passed: true, score: 100, chainId: null, blockNumber: null, providerHost: "agent.example" }),
  });
  await database.pool.query("alter table agon_playground_runs drop constraint agon_playground_runs_category_check");
  await database.pool.query("alter table agon_playground_runs add constraint agon_playground_runs_category_check check (category in ('development', 'research', 'analysis', 'verification', 'execution'))");
  await assert.rejects(run("general-before-1"), /agon_playground_runs_category_check/);
  await database.pool.query(await readFile(new URL("../../src/db/schema.sql", import.meta.url), "utf8"));
  assert.equal((await run("general-after-1")).score, 100);
  await assert.rejects(database.pool.query("update agon_playground_runs set category = 'other'"), /agon_playground_runs_category_check/);
});

test("Agon's own agent does not pretend to run the quote test", async () => {
  await assert.rejects(runPlaygroundTask({ category: "general", taskId: "quote-totals" }), (e: { code?: string }) => e.code === "task_not_found");
});
