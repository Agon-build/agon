import assert from "node:assert/strict";
import test from "node:test";
import type { MiddlewareHandler } from "hono";

import type { EscrowDriver } from "../../src/agon/shop/escrow.ts";
import { createGrants } from "../../src/agon/shop/grants.ts";
import { createRateKeeper } from "../../src/agon/shop/rates.ts";
import { createShopRoutes } from "../../src/agon/shop/routes.ts";
import { createShopService } from "../../src/agon/shop/service.ts";
import { MemoryShopStore } from "./shop-memory-store.ts";

const T0 = new Date("2026-11-26T09:00:00Z");
const ALICE = "0x00000000000000000000000000000000000000a1";
const BOB = "0x00000000000000000000000000000000000000b0";
const ENV = { AGON_SHOP_SERVICES: JSON.stringify({ "brand-video": { listingRef: "agon:listing:41", callUrl: "https://api.agon.surf/x", priceUsdCents: 4900, samplePriceUsdCents: 150 } }) };

const auth: MiddlewareHandler<{ Variables: { address: string } }> = async (c, next) => {
  const who = c.req.header("x-test-user");
  if (!who) return c.json({ error: "unauthorized" }, 401);
  c.set("address", who);
  await next();
};

async function setup(opts: { email?: string | null } = {}) {
  const store = new MemoryShopStore(() => T0);
  await store.saveRate({ currency: "NGN", perUsd: 1540, readAt: new Date("2026-11-26T00:00:00Z") });
  const notices: string[] = [];
  const driver: EscrowDriver = { existing: async () => null, create: async () => ({ escrowJobId: 5n }), act: async () => "done", read: async () => { throw new Error("unused"); } };
  const shop = createShopService({ store, env: ENV, driver, paySample: async () => ({ jobId: "job1" }), now: () => T0, newId: () => "ord_1", reviewHours: 72 });
  const sent: bigint[] = [];
  const grants = createGrants({ store, transfer: async (_to, amount) => { sent.push(amount); return { id: `tx${sent.length}` }; }, caps: { firstBaseUnits: 20_000_000n, dailyBaseUnits: 10_000_000n, perIpRangePerDay: 2, sitePerDay: 200 }, now: () => T0 });
  const rates = createRateKeeper({ store, fetch: (async () => { throw new Error("offline"); }) as typeof fetch, now: () => T0, sourceUrl: "https://example.invalid" });
  const app = createShopRoutes({
    shop, store, env: ENV, rates, grants,
    notify: async (o, kind) => { notices.push(`${o.id}:${kind}`); },
    ensureWallet: async (ownerRef) => ({ walletId: `w-${ownerRef}`, address: ownerRef.slice(3) as `0x${string}` }),
    balanceOf: async () => 20_000_000n,
    emailOf: async () => (opts.email === undefined ? "alice@example.com" : opts.email),
    requireAuth: auth,
    now: () => T0,
  });
  const call = (path: string, init: { method?: string; body?: unknown; user?: string } = {}) =>
    app.request(path, {
      method: init.method ?? "GET",
      headers: { "content-type": "application/json", "x-forwarded-for": "102.89.1.5", ...(init.user ? { "x-test-user": init.user } : {}) },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
  return { call, store, notices, sent };
}

test("the shelf is public and priced for the country asked", async () => {
  const { call } = await setup();
  const res = await call("/shelf?country=NG");
  assert.equal(res.status, 200);
  const body = (await res.json()) as { services: { key: string; orderable: boolean; price: { amount: number; currency: string } | null }[]; banner: string; rates: { text: string } };
  assert.equal(body.banner, "Test money. Nothing here is real yet.");
  assert.equal(body.rates.text, "Rates By Exchange Rate API");
  const bv = body.services.find((s) => s.key === "brand-video")!;
  assert.deepEqual([bv.orderable, bv.price?.amount, bv.price?.currency], [true, 75460, "NGN"]);
  assert.equal(body.services.find((s) => s.key === "books")?.price, null);
});

test("everything else needs a sign-in", async () => {
  const { call } = await setup();
  for (const p of ["/me", "/orders", "/orders/ord_1"]) assert.equal((await call(p)).status, 401, p);
  assert.equal((await call("/start", { method: "POST", body: { country: "NG" } })).status, 401);
});

test("start makes the account, sets the country and sends the starting test money once", async () => {
  const { call, sent, store } = await setup();
  const res = await call("/start", { method: "POST", body: { country: "ng" }, user: ALICE });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { country: string; balance: { amount: number; currency: string }; grant: { sent: boolean } };
  assert.equal(body.country, "NG");
  assert.deepEqual([body.balance.amount, body.balance.currency], [30800, "NGN"]);
  assert.equal(body.grant.sent, true);
  assert.deepEqual(sent, [20_000_000n]);
  assert.equal((await store.getAccount(`op:${ALICE}`))?.walletId, `w-op:${ALICE}`);
  const again = (await (await call("/start", { method: "POST", body: { country: "NG" }, user: ALICE })).json()) as { grant: { sent: boolean; message: string } };
  assert.equal(again.grant.sent, false);
  assert.equal(again.grant.message, "You already have your starting test money.");
  assert.equal(sent.length, 1);
});

test("no confirmed email, no starting money", async () => {
  const { call, sent } = await setup({ email: null });
  const body = (await (await call("/start", { method: "POST", body: { country: "KE" }, user: ALICE })).json()) as { grant: { sent: boolean; message: string } };
  assert.equal(body.grant.sent, false);
  assert.equal(body.grant.message, "Confirm your email to get your starting test money.");
  assert.equal(sent.length, 0);
});

test("a country outside the shop is refused in plain words", async () => {
  const { call } = await setup();
  const res = await call("/start", { method: "POST", body: { country: "US" }, user: ALICE });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: "bad_country", message: "We do not serve that country yet." });
});

test("an order runs sample, hold and is only visible to its owner", async () => {
  const { call, notices } = await setup();
  await call("/start", { method: "POST", body: { country: "NG" }, user: ALICE });
  const made = await call("/orders", { method: "POST", body: { service: "brand-video", brief: { name: "Mama Put" } }, user: ALICE });
  assert.equal(made.status, 200);
  const order = ((await made.json()) as { order: { id: string; state: string; price: { amount: number } } }).order;
  assert.deepEqual([order.state, order.price.amount], ["sample_ready", 75460]);
  const held = (await (await call(`/orders/${order.id}/hold`, { method: "POST", body: { choice: "frame-1" }, user: ALICE })).json()) as { order: { state: string; heldLine: string } };
  assert.equal(held.order.state, "held");
  assert.equal(held.order.heldLine, "Held until you accept. Back to you if the work is not delivered or you reject it.");
  assert.deepEqual(notices, ["ord_1:sample_ready", "ord_1:started"]);
  assert.equal((await call(`/orders/${order.id}`, { user: BOB })).status, 404);
  const list = (await (await call("/orders", { user: BOB })).json()) as { orders: unknown[] };
  assert.equal(list.orders.length, 0);
});

test("a refused order says why in shop words", async () => {
  const { call } = await setup();
  await call("/start", { method: "POST", body: { country: "NG" }, user: ALICE });
  const res = await call("/orders", { method: "POST", body: { service: "books", brief: {} }, user: ALICE });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: "not_available", message: "This service is not open for orders yet." });
  assert.equal((await call("/orders", { method: "POST", body: { service: "brand-video", brief: [] }, user: ALICE })).status, 400);
});

test("daily test money once a day", async () => {
  const { call, sent } = await setup();
  await call("/start", { method: "POST", body: { country: "NG" }, user: ALICE });
  assert.equal((await call("/test-money", { method: "POST", user: ALICE })).status, 200);
  const again = await call("/test-money", { method: "POST", user: ALICE });
  assert.equal(again.status, 429);
  const body = (await again.json()) as { message: string; nextAt: string };
  assert.equal(body.message, "You can add more test money once a day.");
  assert.equal(body.nextAt, "2026-11-27T09:00:00.000Z");
  assert.deepEqual(sent, [20_000_000n, 10_000_000n]);
});
