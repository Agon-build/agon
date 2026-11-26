import assert from "node:assert/strict";
import test from "node:test";

import { shelf, shopServiceFor } from "../../src/agon/shop/catalog.ts";

const ORDER = ["brand-video", "product-photos", "brand-kit", "social-pack", "books"];
const video = { "brand-video": { listingRef: "agon:listing:41", callUrl: "https://api.agon.surf/agon/agents/studio/brand-video", priceUsdCents: 4900, samplePriceUsdCents: 150 } };

test("the shelf lists five services in a fixed order, none orderable without settings", () => {
  const list = shelf({});
  assert.deepEqual(list.map((s) => s.key), ORDER);
  assert.ok(list.every((s) => s.orderable === false && s.priceUsdCents === null));
  assert.ok(list.every((s) => s.title.length > 0 && s.youGet.length > 0 && s.deliveryTime.length > 0));
});

test("how each service is paid", () => {
  const pay = Object.fromEntries(shelf({}).map((s) => [s.key, s.pay]));
  assert.deepEqual(pay, { "brand-video": "escrow", "product-photos": "per-call", "brand-kit": "escrow", "social-pack": "escrow", books: "per-call" });
});

test("a service turns on when its price and listing are set", () => {
  const list = shelf({ AGON_SHOP_SERVICES: JSON.stringify(video) });
  const bv = list.find((s) => s.key === "brand-video")!;
  assert.equal(bv.orderable, true);
  assert.equal(bv.priceUsdCents, 4900);
  assert.equal(bv.samplePriceUsdCents, 150);
  assert.equal(bv.listingRef, "agon:listing:41");
  assert.equal(bv.callUrl, "https://api.agon.surf/agon/agents/studio/brand-video");
  assert.ok(list.filter((s) => s.key !== "brand-video").every((s) => !s.orderable));
});

test("a bad settings value turns every service off", () => {
  for (const bad of ["{", "[]", JSON.stringify({ "brand-video": { listingRef: "", priceUsdCents: 4900 } }), JSON.stringify({ "brand-video": { listingRef: "x", priceUsdCents: -1 } }), JSON.stringify({ "brand-video": { listingRef: "x", callUrl: "ftp://x", priceUsdCents: 100 } }), JSON.stringify({ nope: { listingRef: "x", priceUsdCents: 100 } })]) {
    assert.ok(shelf({ AGON_SHOP_SERVICES: bad }).every((s) => !s.orderable), bad);
  }
});

test("the hidden test service is never on the shelf but can be looked up when set", () => {
  const env = { AGON_SHOP_TEST_SERVICE: JSON.stringify({ listingRef: "agon:listing:99", callUrl: "https://api.agon.surf/agon/agents/studio/test", priceUsdCents: 100, samplePriceUsdCents: 10, pay: "escrow" }) };
  assert.ok(!shelf(env).some((s) => (s.key as string) === "test-service"));
  const t = shopServiceFor("test-service", env);
  assert.equal(t?.orderable, true);
  assert.equal(t?.pay, "escrow");
  assert.equal(shopServiceFor("test-service", {}), null);
  assert.equal(shopServiceFor("brand-video", {})?.orderable, false);
  assert.equal(shopServiceFor("nothing", {}), null);
});
