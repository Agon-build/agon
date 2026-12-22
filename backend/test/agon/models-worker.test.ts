import assert from "node:assert/strict";
import test from "node:test";

import type { ProviderResult } from "../../src/agon/models/provider.ts";
import { runModelWorker } from "../../src/agon/models/worker.ts";
import { ALICE, answer, TX, world } from "./models-service-helper.ts";

type World = Awaited<ReturnType<typeof world>>;
const work = (w: World) => runModelWorker({ store: w.store, service: w.service, now: w.now, log: (m) => w.logs.push(m) });

/// A confirmed request whose server stopped before doing anything.
async function stoppedReserved() {
  const w = await world();
  const q = await w.quote();
  assert.ok((await w.service.confirm(ALICE, q.id)).ok);
  const job = w.jobs.splice(0)[0]!;
  return { w, id: q.id, job, row: async () => (await w.store.get(q.id))! };
}

test("reserved: left alone for two minutes, then released", async () => {
  const { w, row, job } = await stoppedReserved();
  w.advance(119);
  await work(w);
  assert.equal((await row()).state, "reserved");
  w.advance(2);
  await work(w);
  const r = await row();
  assert.deepEqual([r.state, r.reason, await w.spent()], ["not_charged", "interrupted", 0n]);
  await job();
  assert.equal(w.ran.length, 0, "the late start stops before Anthropic");
  assert.equal((await row()).state, "not_charged");
});

test("running: released after three minutes and never sent again", async () => {
  const w = await world();
  const q = await w.quote();
  let arrive!: (r: ProviderResult) => void;
  w.s.result = () => new Promise((resolve) => { arrive = resolve; });
  await w.service.confirm(ALICE, q.id);
  const running = w.finish();
  await new Promise((resolve) => setImmediate(resolve));
  w.advance(179);
  await work(w);
  assert.equal((await w.store.get(q.id))!.state, "running");
  w.advance(2);
  await work(w);
  arrive(answer());
  await running;
  const r = (await w.store.get(q.id))!;
  assert.deepEqual([r.state, r.reason, r.reply, r.providerCost], ["not_charged", "interrupted", null, 325n]);
  assert.deepEqual([w.ran.length, w.settled.length, await w.spent()], [1, 0, 0n]);
});

/// A saved reply whose charge did not finish.
async function stoppedCharging(paymentId: string | null = null) {
  const w = await world();
  w.s.settle = () => (paymentId ? { state: "pending", paymentId } : { state: "unknown", detail: "TimeoutError" });
  const r = await w.buy();
  assert.equal(r.state, "charging");
  return { w, row: async () => (await w.store.get(r.id))! };
}

test("answered: a saved reply is charged once", async () => {
  const { w, row } = await stoppedCharging();
  const r = await row();
  await w.store.advance(r.id, ["charging"], "answered", {}, w.now());
  w.s.settle = (amount) => ({ state: "completed", txHash: TX, amount });
  await work(w);
  await work(w);
  assert.deepEqual([(await row()).state, await w.spent(), w.settled.length], ["charged", 5_080n, 2]);
});

test("charging: the same amount is tried again while the signature is good", async () => {
  const { w, row } = await stoppedCharging();
  w.advance(91);
  w.s.settle = (amount) => ({ state: "completed", txHash: TX, amount });
  await work(w);
  assert.deepEqual([(await row()).state, w.settled], ["charged", [5_080n, 5_080n]]);
});

test("charging, signature expired: the chain decides", async () => {
  for (const [used, state, spent] of [[true, "charged", 5_080n], [false, "not_charged", 0n], [null, "charging", 5_325n]] as const) {
    const { w, row } = await stoppedCharging();
    w.s.used = used;
    w.advance(330);
    await work(w);
    const r = await row();
    assert.deepEqual([r.state, r.reply, await w.spent(), w.settled.length], [state, "A fine reply", spent, 1]);
    if (used === null) assert.ok(w.logs.some((m) => m.includes("could not be read")));
  }
});

test("charging, signature expired: Circle's final answer is used first", async () => {
  const { w, row } = await stoppedCharging("5b3f6c1e-9d2a-4f08-b1c7-2e9a14d0c3aa");
  w.s.status = { state: "completed", txHash: TX, amount: 5_080n };
  w.advance(330);
  await work(w);
  const r = await row();
  assert.deepEqual([r.state, r.txHash, r.charge], ["charged", TX, 5_080n]);
});

test("one request that breaks does not stop the others, and tidy still runs", async () => {
  const { w, row } = await stoppedReserved();
  w.advance(400);
  const stale = await w.quote();
  w.advance(400);
  const service = { ...w.service, close: async () => { throw new Error("database"); } };
  await runModelWorker({ store: w.store, service, now: w.now, log: (m) => w.logs.push(m) });
  assert.equal((await row()).state, "reserved");
  assert.deepEqual([(await w.store.get(stale.id))!.state, (await w.store.get(stale.id))!.text], ["expired", null]);
});

test("charging: the first attempt is given 90 seconds before another is sent", async () => {
  const { w, row } = await stoppedCharging();
  w.advance(89);
  await work(w);
  assert.deepEqual([(await row()).state, w.settled.length], ["charging", 1]);
});

test("a repeat that Circle refuses is not called free while the first may still land", async () => {
  const { w, row } = await stoppedCharging();
  w.advance(91);
  w.s.settle = () => ({ state: "failed", reason: "duplicate" });
  await work(w);
  assert.deepEqual([(await row()).state, await w.spent()], ["charging", 5_325n], "still confirming");
  w.s.used = true;
  w.advance(240);
  await work(w);
  assert.deepEqual([(await row()).state, await w.spent()], ["charged", 5_080n]);
});

test("a first attempt refused after the worker may have repeated it is not called free either", async () => {
  const w = await world();
  w.s.settle = () => { w.advance(95); return { state: "failed", reason: "duplicate" }; };
  assert.equal((await w.buy()).state, "charging");
});
