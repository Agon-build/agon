import assert from "node:assert/strict";
import test from "node:test";

import type { CreateHold, EscrowAction, EscrowDriver } from "../../src/agon/shop/escrow.ts";
import { createShopService, MAX_UPLOAD_BYTES, type SamplePayer } from "../../src/agon/shop/service.ts";
import { MemoryShopStore } from "./shop-memory-store.ts";

const T0 = new Date("2026-11-26T09:00:00Z");
const BUYER = "0x00000000000000000000000000000000000000b1" as const;
const ENV = {
  AGON_SHOP_SERVICES: JSON.stringify({
    "brand-video": { listingRef: "agon:listing:41", callUrl: "https://api.agon.surf/agon/agents/studio/brand-video", priceUsdCents: 4900, samplePriceUsdCents: 150 },
    "product-photos": { listingRef: "agon:listing:42", callUrl: "https://api.agon.surf/agon/agents/studio/product-photos", priceUsdCents: 200 },
  }),
};

async function setup(opts: { sample?: SamplePayer; createResult?: { escrowJobId: bigint } | { failed: string }; existing?: bigint | null } = {}) {
  let clock = T0;
  const store = new MemoryShopStore(() => clock);
  await store.upsertAccount({ ownerRef: "op:alice", email: "a@example.com", walletId: "w-alice", walletAddress: BUYER, country: "NG" });
  await store.saveRate({ currency: "NGN", perUsd: 1540, readAt: new Date("2026-11-26T00:00:00Z") });
  await store.saveRate({ currency: "KES", perUsd: 130, readAt: new Date("2026-11-26T00:00:00Z") });
  const creates: CreateHold[] = [];
  const acts: { action: EscrowAction; jobId: bigint; walletId: string; hash?: string }[] = [];
  const driver: EscrowDriver = {
    existing: async () => opts.existing ?? null,
    create: async (o) => { creates.push(o); return opts.createResult ?? { escrowJobId: 7n }; },
    act: async (action, jobId, o) => { acts.push({ action, jobId, walletId: o.walletId, hash: o.hash }); return "done"; },
    read: async () => { throw new Error("not used"); },
  };
  const paid: { listingRef: string; callUrl: string; amountUsdCents: number }[] = [];
  const sample: SamplePayer = opts.sample ?? (async (a) => { paid.push({ listingRef: a.listingRef, callUrl: a.callUrl, amountUsdCents: a.amountUsdCents }); return { jobId: `job${paid.length}` }; });
  let n = 0;
  const shop = createShopService({ store, env: ENV, driver, paySample: sample, now: () => clock, newId: () => `ord_${++n}`, reviewHours: 72 });
  return { shop, store, creates, acts, paid, advance: (ms: number) => { clock = new Date(clock.getTime() + ms); } };
}

const brief = { name: "Mama Put", sells: "jollof rice", files: [{ name: "logo.png", contentType: "image/png", bytes: 120_000 }] };

test("a sample order is priced in the buyer's currency and pays the sample price", async () => {
  const { shop, paid } = await setup();
  const o = await shop.orderSample("op:alice", "brand-video", brief);
  assert.ok(!("refused" in o));
  assert.equal(o.state, "sample_ready");
  assert.equal(o.priceUsdCents, 4900);
  assert.equal(o.currency, "NGN");
  assert.equal(o.localAmount, 75460);
  assert.equal(o.sampleJobId, "job1");
  assert.deepEqual(paid, [{ listingRef: "agon:listing:41", callUrl: "https://api.agon.surf/agon/agents/studio/brand-video", amountUsdCents: 150 }]);
});

test("a per call order is the whole order", async () => {
  const { shop, paid } = await setup();
  const o = await shop.orderSample("op:alice", "product-photos", { files: [{ name: "a.jpg", contentType: "image/jpeg", bytes: 1000 }] });
  assert.ok(!("refused" in o));
  assert.equal(o.state, "delivered");
  assert.deepEqual(paid, [{ listingRef: "agon:listing:42", callUrl: "https://api.agon.surf/agon/agents/studio/product-photos", amountUsdCents: 200 }]);
});

test("a refused sample ends refunded with the reason", async () => {
  const { shop } = await setup({ sample: async () => ({ refused: "insufficient_funds" }) });
  const o = await shop.orderSample("op:alice", "brand-video", brief);
  assert.deepEqual(o, { refused: "insufficient_funds" });
});

test("services that are not for sale, accounts without a country, and bad files are refused before paying", async () => {
  const { shop, paid, store } = await setup();
  assert.deepEqual(await shop.orderSample("op:alice", "brand-kit", brief), { refused: "not_available" });
  assert.deepEqual(await shop.orderSample("op:alice", "test-service", brief), { refused: "not_available" });
  assert.deepEqual(await shop.orderSample("op:nobody", "brand-video", brief), { refused: "no_account" });
  await store.upsertAccount({ ownerRef: "op:bob", email: "b@example.com", walletId: "w-bob", walletAddress: BUYER });
  assert.deepEqual(await shop.orderSample("op:bob", "brand-video", brief), { refused: "no_country" });
  for (const files of [
    [{ name: "big.png", contentType: "image/png", bytes: MAX_UPLOAD_BYTES + 1 }],
    [{ name: "doc.pdf", contentType: "application/pdf", bytes: 100 }],
    [{ name: "x.svg", contentType: "image/svg+xml", bytes: 100 }],
    "not a list",
  ]) {
    assert.deepEqual(await shop.orderSample("op:alice", "brand-video", { ...brief, files }), { refused: "bad_file" }, JSON.stringify(files));
  }
  assert.equal(MAX_UPLOAD_BYTES, 15 * 1024 * 1024);
  assert.equal(paid.length, 0);
});

test("hold is idempotent per order", async () => {
  const { shop, creates } = await setup();
  const o = await shop.orderSample("op:alice", "brand-video", brief);
  assert.ok(!("refused" in o));
  const [a, b] = await Promise.all([shop.hold("op:alice", o.id, "frame-2"), shop.hold("op:alice", o.id, "frame-2")]);
  const again = await shop.hold("op:alice", o.id, "frame-2");
  assert.equal(creates.length, 1);
  for (const r of [a, b, again]) assert.ok(!("refused" in r) && ["holding", "held"].includes(r.state));
  const held = await shop.get("op:alice", o.id);
  assert.ok(!("refused" in held));
  assert.equal(held.state, "held");
  assert.equal(held.escrowJobId, 7n);
  assert.equal(held.acceptDeadline?.toISOString(), "2026-11-29T09:00:00.000Z");
  assert.equal(creates[0]!.amount, 49_000_000n);
  assert.equal(creates[0]!.listingId, 41n);
  assert.equal(creates[0]!.buyerWalletId, "w-alice");
  assert.equal(creates[0]!.clientReference, held.clientReference);
});

test("a hold whose job already exists on chain is picked up, not paid again", async () => {
  const { shop, creates } = await setup({ existing: 9n });
  const o = await shop.orderSample("op:alice", "brand-video", brief);
  assert.ok(!("refused" in o));
  const h = await shop.hold("op:alice", o.id, "frame-1");
  assert.ok(!("refused" in h) && h.escrowJobId === 9n && h.state === "held");
  assert.equal(creates.length, 0);
});

test("a failed hold leaves the order not paid", async () => {
  const { shop } = await setup({ createResult: { failed: "create_failed" } });
  const o = await shop.orderSample("op:alice", "brand-video", brief);
  assert.ok(!("refused" in o));
  const h = await shop.hold("op:alice", o.id, "frame-1");
  assert.ok(!("refused" in h) && h.state === "not_paid");
});

test("order keeps its priced currency after a country change", async () => {
  const { shop, store } = await setup();
  const o = await shop.orderSample("op:alice", "brand-video", brief);
  assert.ok(!("refused" in o));
  await store.setCountry("op:alice", "KE");
  const later = await shop.get("op:alice", o.id);
  assert.ok(!("refused" in later));
  assert.equal(later.currency, "NGN");
  assert.equal(later.localAmount, 75460);
});

async function delivered() {
  const s = await setup();
  const o = await s.shop.orderSample("op:alice", "brand-video", brief);
  assert.ok(!("refused" in o));
  await s.shop.hold("op:alice", o.id, "frame-1");
  await s.store.updateOrder(o.id, { state: "delivered", reviewDeadline: new Date("2026-11-30T09:00:00Z") }, "held");
  return { ...s, id: o.id };
}

test("accept pays the service from the buyer's side", async () => {
  const { shop, acts, id } = await delivered();
  const r = await shop.accept("op:alice", id);
  assert.ok(!("refused" in r) && r.state === "accepted");
  assert.deepEqual(acts.map((a) => [a.action, a.jobId, a.walletId]), [["accept_submission", 7n, "w-alice"]]);
});

test("one change, then a second change is a new order", async () => {
  const { shop, store, id } = await delivered();
  const r = await shop.askChange("op:alice", id, "Make the logo bigger");
  assert.ok(!("refused" in r) && r.state === "change_asked" && r.changeNote === "Make the logo bigger");
  await store.updateOrder(id, { state: "delivered" }, "change_asked");
  assert.deepEqual(await shop.askChange("op:alice", id, "Again"), { refused: "second_change_is_new_order" });
  assert.deepEqual(await shop.askChange("op:alice", id, ""), { refused: "empty_note" });
});

test("reject holds the money for the dispute window and says when it comes back", async () => {
  const { shop, acts, id } = await delivered();
  const r = await shop.reject("op:alice", id, "Not my brand colours");
  assert.ok(!("refused" in r) && r.state === "rejected");
  assert.equal(r.refundDueAt?.toISOString(), "2026-12-03T09:00:00.000Z");
  assert.equal(acts[0]?.action, "reject");
  assert.match(acts[0]!.hash!, /^0x[0-9a-f]{64}$/);
});

test("another owner's order is not found", async () => {
  const { shop, id } = await delivered();
  assert.deepEqual(await shop.get("op:bob", id), { refused: "not_found" });
  assert.deepEqual(await shop.accept("op:bob", id), { refused: "not_found" });
  assert.deepEqual(await shop.get("op:alice", "ord_missing"), { refused: "not_found" });
});

test("accepting an order that is not delivered is refused", async () => {
  const s = await setup();
  const o = await s.shop.orderSample("op:alice", "brand-video", brief);
  assert.ok(!("refused" in o));
  assert.deepEqual(await s.shop.accept("op:alice", o.id), { refused: "not_ready" });
});
