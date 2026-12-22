import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { Hex } from "viem";

import { PostgresModelStore, type ModelRequest, type ModelStore } from "../../src/agon/models/store.ts";
import type { SignedPayment } from "../../src/agon/models/usage-payment.ts";
import { MemoryModelStore } from "./models-memory-store.ts";

const T0 = new Date("2026-12-22T12:00:00.000Z");
const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);
const DAY = 86_400;

const quote = (over: Partial<ModelRequest> = {}): ModelRequest => ({
  id: randomUUID(), ownerRef: "op:alice", walletRef: "budget:op:alice", network: "arc-testnet", model: "claude-haiku-5-5", rateVersion: "v1",
  rates: { inputPerM: 100_000n, outputPerM: 500_000n }, fee: 5_000n, text: "Héllo 👋\n\nمرحبا  two spaces", textHash: `0x${"ab".repeat(32)}`, inputBound: 250, replyLimit: 600,
  maximum: 5_325n, state: "quoted", quoteExpiresAt: at(300), payment: null, signatureNonce: null, signatureDeadline: null, paymentId: null,
  providerRequestId: null, stopReason: null, inputTokens: null, outputTokens: null, providerCost: 0n, charge: null, txHash: null, reply: null, reason: null,
  createdAt: T0, startedAt: null, dispatchedAt: null, finishedAt: null, updatedAt: T0, ...over,
});
const start = (r: ModelRequest, over: Partial<Parameters<ModelStore["start"]>[0]> = {}) =>
  ({ id: r.id, ownerRef: r.ownerRef, now: at(10), dailyProviderCost: 2_000_000n, worstCase: 325n, unchargedLimit: 10, ...over });
const payment = { x402Version: 2, resource: { url: "https://x", description: "d", mimeType: "text/plain" }, accepted: { scheme: "upto" }, payload: { signature: "0xaa", permit2Authorization: { nonce: "7", deadline: "9" } }, extensions: {} } as unknown as SignedPayment;

async function suite(name: string, make: () => Promise<{ store: ModelStore; close: () => Promise<void> }>) {
  const run = (title: string, body: (store: ModelStore) => Promise<void>) =>
    test(`${name}: ${title}`, async () => { const { store, close } = await make(); try { await body(store); } finally { await close(); } });

  await run("a quote comes back exactly as stored", async (store) => {
    const q = quote({ signatureNonce: 2n ** 255n + 3n, payment });
    await store.insertQuote(q);
    assert.deepEqual(await store.get(q.id), q);
    assert.equal(await store.get(randomUUID()), null);
    assert.equal(await store.get("not-an-id"), null);
  });

  await run("two confirms at once start it once", async (store) => {
    const q = quote();
    await store.insertQuote(q);
    const out = await Promise.all([store.start(start(q)), store.start(start(q))]);
    assert.deepEqual(out.sort(), ["already", "started"]);
    const r = (await store.get(q.id))!;
    assert.equal(r.state, "reserved");
    assert.equal(r.providerCost, 325n);
    assert.deepEqual(r.startedAt, at(10));
  });

  await run("one request at a time for each wallet", async (store) => {
    const a = quote(), b = quote(), c = quote({ ownerRef: "op:bob", walletRef: "budget:op:bob" });
    for (const q of [a, b, c]) await store.insertQuote(q);
    assert.equal(await store.start(start(a)), "started");
    assert.equal(await store.start(start(b)), "busy");
    assert.equal(await store.start(start(c)), "started");
    await store.advance(a.id, ["reserved"], "not_charged", { reason: "interrupted" }, at(20));
    assert.equal(await store.start(start(b)), "started");
  });

  await run("an expired quote and another person's quote do not start", async (store) => {
    const q = quote();
    await store.insertQuote(q);
    assert.equal(await store.start(start(q, { ownerRef: "op:bob" })), "not_found");
    assert.equal(await store.start(start(q, { now: at(300) })), "expired");
    assert.equal(await store.start(start({ ...q, id: randomUUID() })), "not_found");
  });

  await run("the provider's daily budget covers everyone and counts running work", async (store) => {
    const a = quote(), b = quote({ ownerRef: "op:bob", walletRef: "budget:op:bob" });
    await store.insertQuote(a);
    await store.insertQuote(b);
    assert.equal(await store.start(start(a, { dailyProviderCost: 649n })), "started");
    assert.equal(await store.start(start(b, { dailyProviderCost: 649n })), "provider_budget");
    assert.equal((await store.get(b.id))!.state, "quoted");
    assert.equal(await store.start(start(b, { dailyProviderCost: 650n })), "started");
  });

  await run("yesterday's provider cost is not counted", async (store) => {
    const a = quote(), b = quote({ ownerRef: "op:bob", walletRef: "budget:op:bob", quoteExpiresAt: at(2 * DAY) });
    await store.insertQuote(a);
    await store.insertQuote(b);
    assert.equal(await store.start(start(a, { dailyProviderCost: 325n })), "started");
    assert.equal(await store.start(start(b, { dailyProviderCost: 325n, now: at(DAY) })), "started");
  });

  await run("ten uncharged requests today is the limit; ones never sent do not count", async (store) => {
    const fail = async (dispatchedAt: Date | null) => {
      const q = quote();
      await store.insertQuote(q);
      assert.equal(await store.start(start(q)), "started");
      await store.advance(q.id, ["reserved"], "running", { dispatchedAt }, at(11));
      await store.advance(q.id, ["running"], "not_charged", { reason: "provider_failed" }, at(12));
    };
    await fail(null);
    await fail(at(-DAY));
    for (let i = 0; i < 9; i++) await fail(at(11));
    const tenth = quote();
    await store.insertQuote(tenth);
    assert.equal(await store.start(start(tenth)), "started");
    await store.advance(tenth.id, ["reserved"], "not_charged", { reason: "provider_failed", dispatchedAt: at(11) }, at(12));
    const next = quote();
    await store.insertQuote(next);
    assert.equal(await store.start(start(next)), "uncharged_limit");
  });

  await run("a late step changes nothing", async (store) => {
    const q = quote();
    await store.insertQuote(q);
    await store.start(start(q));
    assert.equal(await store.advance(q.id, ["reserved"], "running", { payment, signatureNonce: 7n, signatureDeadline: at(310), dispatchedAt: at(12) }, at(12)), true);
    assert.equal(await store.advance(q.id, ["running"], "not_charged", { reason: "interrupted" }, at(200)), true);
    const closed = (await store.get(q.id))!;
    assert.equal(closed.payment, null, "the signature is erased when the request ends");
    assert.deepEqual(closed.finishedAt, at(200));
    assert.equal(await store.advance(q.id, ["running"], "answered", { reply: "late" }, at(201)), false);
    assert.deepEqual(await store.get(q.id), closed);
  });

  await run("a charged request keeps its receipt", async (store) => {
    const q = quote();
    const txHash = `0x${"cd".repeat(32)}` as Hex;
    await store.insertQuote(q);
    await store.start(start(q));
    await store.advance(q.id, ["reserved"], "running", { payment, dispatchedAt: at(12) }, at(12));
    await store.advance(q.id, ["running"], "answered", { reply: "Hi", stopReason: "end_turn", inputTokens: 200, outputTokens: 120, providerCost: 80n, providerRequestId: "req_1" }, at(13));
    await store.advance(q.id, ["answered"], "charging", { charge: 5_080n, paymentId: "pid" }, at(14));
    assert.equal((await store.open(10)).length, 1);
    await store.advance(q.id, ["charging"], "charged", { txHash }, at(15));
    const r = (await store.get(q.id))!;
    assert.deepEqual([r.state, r.charge, r.txHash, r.reply, r.providerCost, r.payment], ["charged", 5_080n, txHash, "Hi", 80n, null]);
    assert.equal((await store.open(10)).length, 0);
  });

  await run("the list is the person's own started requests, newest first", async (store) => {
    const a = quote(), b = quote({ createdAt: at(5) }), open = quote({ createdAt: at(6) }), bob = quote({ ownerRef: "op:bob", walletRef: "budget:op:bob" });
    for (const q of [a, b, open, bob]) await store.insertQuote(q);
    await store.start(start(a));
    await store.advance(a.id, ["reserved"], "not_charged", { reason: "interrupted" }, at(20));
    await store.start(start(b));
    await store.start(start(bob));
    assert.deepEqual((await store.listByOwner("op:alice", 50)).map((r) => r.id), [b.id, a.id]);
    assert.equal((await store.listByOwner("op:alice", 1)).length, 1);
  });

  await run("tidy erases text nobody confirmed, and old text and replies", async (store) => {
    const stale = quote(), fresh = quote({ quoteExpiresAt: at(9_999_999) }), old = quote({ createdAt: at(-31 * DAY), quoteExpiresAt: at(300) });
    for (const q of [stale, fresh, old]) await store.insertQuote(q);
    await store.start(start(old));
    await store.advance(old.id, ["reserved"], "answered", { reply: "secret", charge: 5_080n }, at(11));
    assert.deepEqual(await store.tidy(at(400)), { expired: 1, erased: 0 }, "an open request keeps its text");
    await store.advance(old.id, ["answered"], "charged", {}, at(401));
    assert.deepEqual(await store.tidy(at(402)), { expired: 0, erased: 1 });
    assert.deepEqual(await store.tidy(at(403)), { expired: 0, erased: 0 });
    const [s, f, o] = await Promise.all([stale, fresh, old].map((q) => store.get(q.id)));
    assert.deepEqual([s!.state, s!.text], ["expired", null]);
    assert.equal(f!.text, fresh.text);
    assert.deepEqual([o!.text, o!.reply, o!.charge], [null, null, 5_080n]);
  });
}

await suite("memory", async () => ({ store: new MemoryModelStore(), close: async () => {} }));

if (process.env.TEST_DATABASE_URL) {
  const { createAgonTestDatabase } = await import("./database-test-helper.ts");
  await suite("postgres", async () => {
    const db = await createAgonTestDatabase("models");
    return { store: new PostgresModelStore(db.pool), close: db.close };
  });

  test("postgres: the schema can be applied again over existing requests", async () => {
    const { readFile } = await import("node:fs/promises");
    const db = await createAgonTestDatabase("models_again");
    try {
      const store = new PostgresModelStore(db.pool);
      const q = quote();
      await store.insertQuote(q);
      await db.pool.query(await readFile(new URL("../../src/db/schema.sql", import.meta.url), "utf8"));
      assert.deepEqual(await store.get(q.id), q);
    } finally { await db.close(); }
  });
}
