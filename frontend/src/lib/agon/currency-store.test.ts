import assert from "node:assert/strict";
import test from "node:test";

import { currencyStore } from "./currency-store.ts";

const START = Date.parse("2026-12-25T21:00:00Z");
const RATES: Record<string, number> = { NGN: 1395.7, KES: 129.96 };

/// A device in `country`, with its storage, clock and answers in hand.
function device(country: string | null, opts: { languages?: string[]; saved?: Record<string, string> } = {}) {
  const saved = new Map(Object.entries(opts.saved ?? {}));
  const d = { now: START, asked: [] as (string | null)[], down: false, hold: null as Promise<void> | null };
  const make = () => currencyStore({
    read: (k) => saved.get(k) ?? null,
    write: (k, v) => { if (v === null) saved.delete(k); else saved.set(k, v); },
    get: async (currency) => {
      d.asked.push(currency);
      if (d.hold) await d.hold;
      if (d.down) throw new Error("down");
      const c = currency ?? country;
      if (c === "USD") return { currency: c, rate: { currency: "USD", perUsd: 1, readAt: "" } };
      return { currency: c, rate: c && RATES[c] ? { currency: c, perUsd: RATES[c], readAt: new Date(START).toISOString() } : null };
    },
    languages: () => opts.languages ?? ["en"],
    now: () => d.now,
  });
  return Object.assign(d, { saved, make });
}
const settle = () => new Promise<void>((r) => setTimeout(r, 0));

test("the country decides until the person does, and the choice is kept", async () => {
  const d = device("NGN");
  const s = d.make();
  s.subscribe(() => {});
  await settle();
  assert.deepEqual([s.get().rate.currency, s.get().choice, s.get().status], ["NGN", null, "ready"]);
  await s.choose("KES");
  assert.deepEqual([s.get().rate.currency, s.get().choice], ["KES", "KES"]);
  const later = d.make();
  later.subscribe(() => {});
  assert.equal(later.get().rate.currency, "KES", "the next visit starts in it");
  await later.choose(null);
  assert.deepEqual([later.get().rate.currency, later.get().choice], ["NGN", null]);
});

test("an unknown country falls to the browser's language, then to dollars", async () => {
  const kenya = device(null, { languages: ["en-KE"] });
  const a = kenya.make();
  a.subscribe(() => {});
  await settle();
  assert.equal(a.get().rate.currency, "KES");
  const b = device(null).make();
  b.subscribe(() => {});
  await settle();
  assert.deepEqual([b.get().rate.currency, b.get().status], ["USD", "ready"]);
});

test("a rate is read again after an hour, not on every page", async () => {
  const d = device("NGN");
  const s = d.make();
  s.subscribe(() => {});
  await settle();
  await s.again();
  d.make().subscribe(() => {});
  await settle();
  assert.equal(d.asked.length, 1);
  d.now += 3_600_000;
  await s.again();
  assert.equal(d.asked.length, 2);
});

test("a failed reading keeps the last good one until it is two days old", async () => {
  const d = device("NGN");
  const s = d.make();
  s.subscribe(() => {});
  await settle();
  d.down = true;
  d.now += 5 * 3_600_000;
  await s.again();
  assert.deepEqual([s.get().rate.currency, s.get().status], ["NGN", "ready"]);
  d.now += 48 * 3_600_000;
  await s.again();
  assert.deepEqual([s.get().rate.currency, s.get().status], ["USD", "failed"]);
});

test("a choice with no rate shows dollars and says so", async () => {
  const s = device("NGN").make();
  s.subscribe(() => {});
  await settle();
  await s.choose("GHS");
  assert.deepEqual([s.get().rate.currency, s.get().wanted, s.get().status], ["USD", "GHS", "failed"]);
});

test("the last choice wins when two overlap", async () => {
  const d = device("NGN");
  const s = d.make();
  s.subscribe(() => {});
  await settle();
  let release = () => {};
  d.hold = new Promise<void>((r) => { release = r; });
  const slow = s.choose("KES");
  d.hold = null;
  await s.choose("USD");
  release();
  await slow;
  assert.deepEqual([s.get().rate.currency, s.get().choice], ["USD", "USD"]);
});

test("spoiled storage is ignored", async () => {
  const s = device("NGN", { saved: { "agon:currency": "NOPE", "agon:currency:rate": "{" } }).make();
  s.subscribe(() => {});
  await settle();
  assert.equal(s.get().rate.currency, "NGN");
});
