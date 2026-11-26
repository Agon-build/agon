import assert from "node:assert/strict";
import test from "node:test";

import { COUNTRIES, countryOf } from "../../src/agon/shop/countries.ts";
import { localAmount, usdCentsToBaseUnits, type Rate } from "../../src/agon/shop/money.ts";

const NOW = new Date("2026-11-26T09:00:00Z");
const hoursBefore = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const ngn = (readAt = new Date("2026-11-26T08:00:00Z")): Rate => ({ currency: "NGN", perUsd: 1540, readAt });

test("the three release countries and their currencies", () => {
  assert.deepEqual(COUNTRIES.map((c) => [c.code, c.currency]), [["NG", "NGN"], ["KE", "KES"], ["GH", "GHS"]]);
  assert.equal(countryOf("NG")?.currency, "NGN");
  assert.equal(countryOf("ng")?.currency, "NGN");
  assert.equal(countryOf("US"), null);
  assert.equal(countryOf(""), null);
});

test("a price in cents shows in naira with the rate line", () => {
  assert.deepEqual(localAmount(1500, ngn(), NOW), {
    kind: "local",
    amount: 23100,
    currency: "NGN",
    rateLine: "1 USD = 1,540 NGN, rate of 26 Nov",
  });
});

test("local amounts round to whole units, half up", () => {
  const kes: Rate = { currency: "KES", perUsd: 129.37, readAt: hoursBefore(1) };
  const shown = localAmount(999, kes, NOW);
  assert.equal(shown.kind, "local");
  assert.equal(shown.amount, 1292);
  const half: Rate = { currency: "GHS", perUsd: 15, readAt: hoursBefore(1) };
  assert.equal(localAmount(10, half, NOW).amount, 2); // 1.5 rounds up
});

test("a rate older than 48 hours shows dollars with a note", () => {
  assert.deepEqual(localAmount(1500, ngn(hoursBefore(49)), NOW), {
    kind: "usd",
    amount: 15,
    note: "Prices in US dollars until today's rate is in.",
  });
  assert.equal(localAmount(1500, ngn(hoursBefore(47)), NOW).kind, "local");
});

test("no rate at all shows dollars", () => {
  assert.equal(localAmount(1500, null, NOW).kind, "usd");
});

test("a rate that is not a positive number is treated as no rate", () => {
  assert.equal(localAmount(1500, { currency: "NGN", perUsd: 0, readAt: hoursBefore(1) }, NOW).kind, "usd");
  assert.equal(localAmount(1500, { currency: "NGN", perUsd: Number.NaN, readAt: hoursBefore(1) }, NOW).kind, "usd");
});

test("cents to USDC base units", () => {
  assert.equal(usdCentsToBaseUnits(2000), 20_000_000n);
  assert.equal(usdCentsToBaseUnits(1), 10_000n);
  assert.throws(() => usdCentsToBaseUnits(-1));
  assert.throws(() => usdCentsToBaseUnits(1.5));
});
