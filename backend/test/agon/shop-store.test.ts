import assert from "node:assert/strict";
import test from "node:test";

import { PostgresShopStore, type ShopOrder, type ShopStore } from "../../src/agon/shop/store.ts";
import { MemoryShopStore } from "./shop-memory-store.ts";

const T0 = new Date("2026-11-26T09:00:00.000Z");
const WALLET = "0x1111111111111111111111111111111111111111" as const;

const order = (over: Partial<ShopOrder> = {}): ShopOrder => ({
  id: "ord_1", ownerRef: "op:alice", service: "brand-video", pay: "escrow", brief: { name: "Mama Put" }, state: "sample_paying",
  priceUsdCents: 4900, sampleUsdCents: 150, currency: "NGN", perUsd: 1540, rateReadAt: T0, localAmount: 75460,
  sampleJobId: null, escrowJobId: null, clientReference: `0x${"01".repeat(32)}`, revisions: 0, checkFailures: 0,
  deliverableHash: null, acceptDeadline: null, reviewDeadline: null, remindedAt: null, changeNote: null, refundDueAt: null, createdAt: T0, updatedAt: T0, ...over,
});

const grant = (over: Partial<Parameters<ShopStore["recordGrant"]>[0]> = {}) => ({
  id: "g1", ownerRef: "op:alice", email: "a@example.com", walletAddress: WALLET, ipRange: "102.89.1.0/24", kind: "first" as const,
  amount: 20_000_000n, circleTxId: "tx1", createdAt: T0, ...over,
});

async function suite(name: string, make: () => Promise<{ store: ShopStore; close: () => Promise<void> }>) {
  test(`${name}: accounts keep their country across updates`, async () => {
    const { store, close } = await make();
    try {
      await store.upsertAccount({ ownerRef: "op:alice", email: "a@example.com", walletId: "w1", walletAddress: WALLET });
      assert.equal((await store.getAccount("op:alice"))?.country, null);
      assert.equal(await store.setCountry("op:alice", "KE"), true);
      await store.upsertAccount({ ownerRef: "op:alice", email: "a@example.com", walletId: "w1", walletAddress: WALLET });
      assert.equal((await store.getAccount("op:alice"))?.country, "KE");
      assert.equal(await store.setCountry("op:nobody", "NG"), false);
    } finally { await close(); }
  });

  test(`${name}: one first grant per email and per wallet`, async () => {
    const { store, close } = await make();
    try {
      assert.equal(await store.recordGrant(grant()), "saved");
      assert.equal(await store.recordGrant(grant({ id: "g2", email: "A@Example.com", walletAddress: "0x2222222222222222222222222222222222222222" })), "duplicate");
      assert.equal(await store.recordGrant(grant({ id: "g3", email: "b@example.com" })), "duplicate");
      assert.equal(await store.recordGrant(grant({ id: "g4", kind: "daily", amount: 10_000_000n })), "saved");
      assert.equal(await store.grantsSince({ ipRange: "102.89.1.0/24" }, new Date(T0.getTime() - 1000)), 2);
      assert.equal(await store.grantsSince({ email: "A@EXAMPLE.COM", kind: "first" }, new Date(T0.getTime() - 1000)), 1);
      assert.equal(await store.grantsSince({}, new Date(T0.getTime() + 1000)), 0);
      assert.equal((await store.lastGrant("op:alice", "daily"))?.id, "g4");
    } finally { await close(); }
  });

  test(`${name}: the newest rate wins`, async () => {
    const { store, close } = await make();
    try {
      await store.saveRate({ currency: "NGN", perUsd: 1500, readAt: new Date("2026-11-25T00:00:00Z") });
      await store.saveRate({ currency: "NGN", perUsd: 1540, readAt: new Date("2026-11-26T00:00:00Z") });
      await store.saveRate({ currency: "NGN", perUsd: 1540, readAt: new Date("2026-11-26T00:00:00Z") });
      assert.equal((await store.latestRate("NGN"))?.perUsd, 1540);
      assert.equal(await store.latestRate("KES"), null);
    } finally { await close(); }
  });

  test(`${name}: an update from a stale state changes nothing`, async () => {
    const { store, close } = await make();
    try {
      await store.createOrder(order());
      assert.equal(await store.updateOrder("ord_1", { state: "sample_ready", sampleJobId: "job9" }, "sample_paying"), true);
      assert.equal(await store.updateOrder("ord_1", { state: "holding" }, "sample_paying"), false);
      const o = await store.getOrder("ord_1");
      assert.equal(o?.state, "sample_ready");
      assert.equal(o?.sampleJobId, "job9");
      assert.equal(o?.localAmount, 75460);
      assert.equal(await store.updateOrder("ord_1", { state: "holding" }, "sample_ready"), true);
      assert.equal(await store.updateOrder("ord_1", { state: "held", escrowJobId: 12345678901234567890n }, "holding"), true);
      assert.equal((await store.getOrder("ord_1"))?.escrowJobId, 12345678901234567890n);
      assert.equal((await store.getOrderByReference(`0x${"01".repeat(32)}`))?.id, "ord_1");
      assert.deepEqual((await store.openEscrowOrders(10)).map((x) => x.id), ["ord_1"]);
      await store.createOrder(order({ id: "ord_2", clientReference: `0x${"02".repeat(32)}`, createdAt: new Date(T0.getTime() + 1000) }));
      assert.deepEqual((await store.listOrders("op:alice", 10)).map((x) => x.id), ["ord_2", "ord_1"]);
      assert.deepEqual((await store.listOrders("op:bob", 10)), []);
    } finally { await close(); }
  });
}

await suite("memory", async () => ({ store: new MemoryShopStore(() => T0), close: async () => {} }));

if (process.env.TEST_DATABASE_URL) {
  const { createAgonTestDatabase } = await import("./database-test-helper.ts");
  await suite("postgres", async () => {
    const db = await createAgonTestDatabase("shop");
    return { store: new PostgresShopStore(db.pool), close: db.close };
  });
}
