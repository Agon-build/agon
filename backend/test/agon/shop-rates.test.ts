import assert from "node:assert/strict";
import test from "node:test";

import { createRateKeeper, RATE_SOURCE_URL } from "../../src/agon/shop/rates.ts";
import { MemoryShopStore } from "./shop-memory-store.ts";

const UPDATED = 1795564951; // 25 Nov 2026 00:02:31 UTC, as the source reports it
const body = (rates: Record<string, unknown>, result = "success") => ({ result, time_last_update_unix: UPDATED, rates });
const good = body({ NGN: 1366.83, KES: 129.98, GHS: 11.88, EUR: 0.92 });

function setup(responses: (() => Promise<Response>)[]) {
  let clock = new Date("2026-11-26T09:00:00Z");
  const calls: string[] = [];
  const fetchStub = (async (url: string | URL) => {
    calls.push(String(url));
    const next = responses.shift();
    if (!next) throw new Error("no more responses");
    return next();
  }) as typeof fetch;
  const store = new MemoryShopStore(() => clock);
  const keeper = createRateKeeper({ store, fetch: fetchStub, now: () => clock, sourceUrl: RATE_SOURCE_URL });
  return { keeper, store, calls, advance: (ms: number) => { clock = new Date(clock.getTime() + ms); } };
}
const ok = (b: unknown) => async () => new Response(JSON.stringify(b), { status: 200 });

test("the source address is the open access endpoint", () => {
  assert.equal(RATE_SOURCE_URL, "https://open.er-api.com/v6/latest/USD");
});

test("a refresh saves the three shop currencies with the source's time", async () => {
  const { keeper, store } = setup([ok(good)]);
  assert.equal(await keeper.refresh(), "saved");
  assert.deepEqual(store.rates.map((r) => r.currency).sort(), ["GHS", "KES", "NGN"]);
  const ngn = await keeper.rateFor("NGN");
  assert.equal(ngn?.perUsd, 1366.83);
  assert.equal(ngn?.readAt.toISOString(), "2026-11-25T00:02:31.000Z");
});

test("at most one read an hour", async () => {
  const { keeper, calls, advance } = setup([ok(good), ok(good)]);
  await keeper.refresh();
  advance(59 * 60_000);
  assert.equal(await keeper.refresh(), "kept");
  assert.equal(calls.length, 1);
  advance(2 * 60_000);
  assert.equal(await keeper.refresh(), "saved");
  assert.equal(calls.length, 2);
});

test("a failed read keeps the last rate", async () => {
  const { keeper, advance } = setup([ok(good), async () => { throw new Error("offline"); }]);
  await keeper.refresh();
  advance(61 * 60_000);
  assert.equal(await keeper.refresh(), "failed");
  assert.equal((await keeper.rateFor("NGN"))?.perUsd, 1366.83);
});

test("an error body, a bad status or a bad number saves nothing", async () => {
  for (const response of [
    ok(body({ NGN: 1366.83 }, "error")),
    async () => new Response("rate limited", { status: 429 }),
    async () => new Response("not json", { status: 200 }),
  ]) {
    const { keeper, store } = setup([response]);
    assert.equal(await keeper.refresh(), "failed");
    assert.equal(store.rates.length, 0);
  }
  const { keeper, store } = setup([ok(body({ NGN: 0, KES: "129", GHS: 11.88 }))]);
  assert.equal(await keeper.refresh(), "saved");
  assert.deepEqual(store.rates.map((r) => r.currency), ["GHS"]);
});

test("a currency outside the shop is never asked for", async () => {
  const { keeper } = setup([ok(good)]);
  await keeper.refresh();
  assert.equal(await keeper.rateFor("EUR"), null);
});
