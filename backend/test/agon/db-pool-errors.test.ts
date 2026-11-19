import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import pg from "pg";

import { keepPoolAlive } from "../../src/db/pool-errors.ts";

test("without a listener a pool error would throw, which is what exited the backend on 14 Nov 2026", () => {
  const bare = new EventEmitter();
  assert.throws(() => bare.emit("error", new Error("Connection terminated unexpectedly")), /Connection terminated unexpectedly/);
});

test("with keepPoolAlive a dropped idle connection is logged once a minute and nothing throws", () => {
  const pool = new EventEmitter();
  const lines: string[] = [];
  keepPoolAlive(pool, (m) => lines.push(m));
  assert.doesNotThrow(() => pool.emit("error", new Error("Connection terminated unexpectedly")));
  assert.doesNotThrow(() => pool.emit("error", new Error("Connection terminated unexpectedly")));
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /idle database connection failed .* Connection terminated unexpectedly/);
});

test("a real pg pool takes the listener", () => {
  const pool = new pg.Pool({ connectionString: "postgres://nobody@127.0.0.1:1/none", max: 1 });
  keepPoolAlive(pool, () => {});
  assert.equal(pool.listenerCount("error"), 1);
  assert.doesNotThrow(() => pool.emit("error", new Error("Connection terminated unexpectedly"), undefined as never));
  void pool.end();
});
