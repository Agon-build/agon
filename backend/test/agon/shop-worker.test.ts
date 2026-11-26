import assert from "node:assert/strict";
import test from "node:test";

import { createTestServiceRunner, TEST_RESULT_HASH } from "../../src/agon/agents/studio/test-service.ts";
import { bannedWordIn, KNOWN_REFUSALS, notice, refusalText, type NoticeKind } from "../../src/agon/shop/copy.ts";
import type { EscrowAction, EscrowDriver } from "../../src/agon/shop/escrow.ts";
import { createNotifier } from "../../src/agon/shop/notify.ts";
import type { OrderState } from "../../src/agon/shop/orders.ts";
import type { ShopOrder } from "../../src/agon/shop/store.ts";
import { createShopWorker } from "../../src/agon/shop/worker.ts";
import { MemoryShopStore } from "./shop-memory-store.ts";

const T0 = new Date("2026-11-26T09:00:00Z");
const H = 3_600_000;
const BUYER = "0x00000000000000000000000000000000000000b1" as const;

const order = (state: OrderState, over: Partial<ShopOrder> = {}): ShopOrder => ({
  id: "ord_1", ownerRef: `op:${BUYER}`, service: "brand-video", pay: "escrow", brief: {}, state, priceUsdCents: 4900, sampleUsdCents: 150,
  currency: "NGN", perUsd: 1540, rateReadAt: T0, localAmount: 75460, sampleJobId: "job1", escrowJobId: 7n, clientReference: `0x${"01".repeat(32)}`,
  revisions: 0, checkFailures: 0, deliverableHash: null, acceptDeadline: new Date(T0.getTime() + 72 * H), reviewDeadline: null, remindedAt: null,
  changeNote: null, refundDueAt: null, createdAt: T0, updatedAt: T0, ...over,
});

async function setup(o: ShopOrder, opts: { actResult?: "done" | { failed: string }; existing?: bigint | null; runner?: boolean } = {}) {
  let clock = T0;
  const store = new MemoryShopStore(() => clock);
  await store.upsertAccount({ ownerRef: o.ownerRef, email: "a@example.com", walletId: "w-buyer", walletAddress: BUYER, country: "NG" });
  await store.createOrder(o);
  const acts: { action: EscrowAction; walletId: string }[] = [];
  const driver: EscrowDriver = {
    existing: async () => opts.existing ?? null,
    create: async () => ({ failed: "unused" }),
    act: async (action, _id, w) => { acts.push({ action, walletId: w.walletId }); return opts.actResult ?? "done"; },
    read: async () => ({ status: 2, amount: 1n, fee: 0n, acceptanceDeadline: T0, reviewDeadline: new Date(T0.getTime() + 72 * H), deliverableHash: TEST_RESULT_HASH }),
  };
  const notices: NoticeKind[] = [];
  const notify = async (_o: ShopOrder, k: NoticeKind) => { notices.push(k); };
  const runner = createTestServiceRunner({ store, driver, serviceWalletId: "w-service", notify, now: () => clock });
  const worker = createShopWorker({ store, driver, now: () => clock, agonWalletId: "w-agon", notify, ...(opts.runner ? { runners: { "brand-video": runner } } : {}) });
  return { worker, store, acts, notices, at: (ms: number) => { clock = new Date(T0.getTime() + ms); } };
}

test("the review window ends: accepted automatically, once", async () => {
  const { worker, store, acts, notices, at } = await setup(order("delivered", { reviewDeadline: new Date(T0.getTime() + 72 * H) }));
  at(71 * H);
  await worker.tick();
  assert.deepEqual(notices, ["accept_reminder"]);
  await worker.tick();
  assert.deepEqual(notices, ["accept_reminder"], "the reminder goes once");
  at(73 * H);
  await worker.tick();
  await worker.tick();
  assert.equal((await store.getOrder("ord_1"))?.state, "accepted");
  assert.deepEqual(acts, [{ action: "auto_accept", walletId: "w-agon" }]);
  assert.deepEqual(notices, ["accept_reminder", "accepted"]);
});

test("nothing happens before a deadline", async () => {
  const { worker, acts, notices } = await setup(order("delivered", { reviewDeadline: new Date(T0.getTime() + 72 * H) }));
  await worker.tick();
  assert.deepEqual([acts, notices], [[], []]);
});

test("the service missed its window: the buyer's money comes back", async () => {
  const { worker, store, acts, notices, at } = await setup(order("working"));
  at(73 * H);
  await worker.tick();
  assert.equal((await store.getOrder("ord_1"))?.state, "refunded");
  assert.deepEqual(acts, [{ action: "fail", walletId: "w-buyer" }]);
  assert.deepEqual(notices, ["refunded"]);
});

test("a step that does not go through is tried again later, and the order does not move", async () => {
  const { worker, store, at } = await setup(order("working"), { actResult: { failed: "fail_failed" } });
  at(73 * H);
  await worker.tick();
  assert.equal((await store.getOrder("ord_1"))?.state, "working");
});

test("a change that never came is rejected for the buyer, then refunded after the hold", async () => {
  const { worker, store, acts, notices, at } = await setup(order("change_asked", { revisions: 1, reviewDeadline: new Date(T0.getTime() + 72 * H) }));
  at(71.5 * H);
  await worker.tick();
  const rejected = await store.getOrder("ord_1");
  assert.equal(rejected?.state, "rejected");
  assert.equal(rejected?.refundDueAt?.toISOString(), new Date(T0.getTime() + 71.5 * H + 7 * 24 * H).toISOString());
  at(71.5 * H + 7 * 24 * H + 1000);
  await worker.tick();
  assert.equal((await store.getOrder("ord_1"))?.state, "refunded");
  assert.deepEqual(acts.map((a) => [a.action, a.walletId]), [["reject", "w-buyer"], ["claim_refund", "w-buyer"]]);
  assert.deepEqual(notices, ["rejected", "refunded"]);
});

test("a hold left half done is finished from the contract or given up", async () => {
  const found = await setup(order("holding", { escrowJobId: null }), { existing: 11n });
  found.at(31 * 60_000);
  await found.worker.tick();
  const o = await found.store.getOrder("ord_1");
  assert.deepEqual([o?.state, o?.escrowJobId], ["held", 11n]);
  const lost = await setup(order("holding", { escrowJobId: null }));
  lost.at(31 * 60_000);
  await lost.worker.tick();
  assert.equal((await lost.store.getOrder("ord_1"))?.state, "not_paid");
  const fresh = await setup(order("holding", { escrowJobId: null }));
  fresh.at(5 * 60_000);
  await fresh.worker.tick();
  assert.equal((await fresh.store.getOrder("ord_1"))?.state, "holding");
});

test("the test service takes the job, hands in its result and the order is delivered", async () => {
  const { worker, store, acts, notices } = await setup(order("held"), { runner: true });
  await worker.tick();
  const o = await store.getOrder("ord_1");
  assert.equal(o?.state, "delivered");
  assert.equal(o?.deliverableHash, TEST_RESULT_HASH);
  assert.equal(o?.reviewDeadline?.toISOString(), new Date(T0.getTime() + 72 * H).toISOString());
  assert.deepEqual(acts.map((a) => [a.action, a.walletId]), [["accept", "w-service"], ["submit", "w-service"]]);
  assert.deepEqual(notices, ["started", "delivered"]);
});

test("the test service delivers the one change without a new hand-in", async () => {
  const { worker, store, acts, notices } = await setup(order("change_asked", { revisions: 1, reviewDeadline: new Date(T0.getTime() + 72 * H) }), { runner: true });
  await worker.tick();
  assert.equal((await store.getOrder("ord_1"))?.state, "delivered");
  assert.deepEqual(acts, []);
  assert.deepEqual(notices, ["delivered"]);
});

test("no shop copy contains a banned word", () => {
  for (const code of [...KNOWN_REFUSALS, "something_new"]) assert.equal(bannedWordIn(refusalText(code)), null, code);
  const kinds: NoticeKind[] = ["received", "sample_ready", "started", "delivered", "accept_reminder", "accepted", "refunded", "failed", "rejected", "not_paid"];
  for (const service of ["brand-video", "product-photos", "brand-kit", "social-pack", "books", "test-service"] as const) {
    for (const k of kinds) {
      const m = notice(order("delivered", { service, reviewDeadline: T0, refundDueAt: T0 }), k, "https://agon.surf");
      for (const text of [m.title, m.body]) {
        assert.equal(bannedWordIn(text), null, `${service} ${k}: ${text}`);
        assert.ok(!text.includes("—") && !text.includes(" + "), text);
      }
    }
  }
  assert.equal(bannedWordIn("Your wallet"), "wallet");
  assert.equal(bannedWordIn("Search for a parcel"), null, "whole words only");
});

test("notices go to the bell and email once per step", async () => {
  const rows: { eventKey: string; channel: string; operator: string }[] = [];
  const notify = createNotifier({ queue: { enqueue: async (r) => { rows.push(...r); return r.length; } }, siteUrl: "https://agon.surf/", now: () => T0 });
  await notify(order("delivered"), "delivered");
  assert.deepEqual(rows.map((r) => [r.eventKey, r.channel, r.operator]), [["shop:ord_1:delivered", "bell", BUYER], ["shop:ord_1:delivered", "email", BUYER]]);
  const m = notice(order("delivered"), "delivered", "https://agon.surf/");
  assert.equal(m.href, "https://agon.surf/shop/jobs/ord_1");
  assert.match(m.body, /\(Test money\. Nothing here is real yet\.\)$/);
});
