import assert from "node:assert/strict";
import test from "node:test";

import { compareQuotes, formatAmount, parseAmount, readingFromReply, type QuoteOffer, type QuoteReading } from "../../src/agon/agents/business/quotes.ts";

const offer = (o: Partial<QuoteOffer> & { seller: string }): QuoteOffer => ({ unitPrice: null, quantity: null, delivery: null, total: null, currency: null, ...o });
const reading = (offers: QuoteOffer[], over: Partial<QuoteReading> = {}): QuoteReading => ({ item: null, quantity: null, currency: null, offers, ...over });

test("amounts are read exactly and refused, not rounded, past four decimals", () => {
  assert.equal(parseAmount("450"), 4_500_000n);
  assert.equal(parseAmount("1,500.50"), 15_005_000n);
  assert.equal(parseAmount("NGN 3,000"), 30_000_000n);
  assert.equal(parseAmount("₦470"), 4_700_000n);
  assert.equal(parseAmount("0.0001"), 1n);
  assert.equal(parseAmount("1.23456"), "too_precise");
  assert.equal(parseAmount("free"), null);
  assert.equal(parseAmount(""), null);
});

test("amounts are written for people, cents only when there are any", () => {
  assert.equal(formatAmount("NGN", 480_000_000n), "NGN 48,000");
  assert.equal(formatAmount("KES", 15_005_000n), "KES 1,500.50");
  assert.equal(formatAmount("USD", 12_345n), "USD 1.2345");
  assert.equal(formatAmount("GHS", 0n), "GHS 0");
});

test("the design's example: two suppliers of 100 boxes, one with paid delivery", () => {
  const out = compareQuotes(reading([
    offer({ seller: "Kola", unitPrice: "450", delivery: "3,000", currency: "NGN" }),
    offer({ seller: "Ada", unitPrice: "470", delivery: "0", currency: "NGN" }),
  ], { item: "boxes", quantity: 100 }), {});
  assert.ok(out.ok);
  assert.equal(out.value.answer, "Ada costs NGN 1,000 less.");
  assert.equal(out.value.basis, "For 100 boxes, including delivery");
  assert.deepEqual(out.value.offers, [
    { seller: "Kola", total: "NGN 48,000", breakdown: "NGN 450 × 100 and NGN 3,000 delivery" },
    { seller: "Ada", total: "NGN 47,000", breakdown: "NGN 470 × 100 with free delivery" },
  ]);
  assert.deepEqual(out.value.cheapest, ["Ada"]);
  assert.equal(out.value.difference, "NGN 1,000");
  assert.deepEqual(out.value.assumptions, []);
});

test("what the buyer typed wins over the reading", () => {
  const r = reading([offer({ seller: "A", unitPrice: "10" }), offer({ seller: "B", unitPrice: "12" })], { quantity: 5, currency: "USD" });
  const out = compareQuotes(r, { currency: "kes", quantity: 50 });
  assert.ok(out.ok);
  assert.equal(out.value.currency, "KES");
  assert.equal(out.value.quantity, 50);
  assert.equal(out.value.offers[0]!.total, "KES 500");
});

test("three offers name the cheapest and the next one", () => {
  const out = compareQuotes(reading([
    offer({ seller: "A", total: "900" }), offer({ seller: "B", total: "700" }), offer({ seller: "C", total: "750" }),
  ], { currency: "GHS" }), {});
  assert.ok(out.ok);
  assert.equal(out.value.answer, "B costs least, GHS 50 less than C.");
  assert.equal(out.value.basis, "For the totals as quoted, including delivery");
});

test("equal totals say so", () => {
  const two = compareQuotes(reading([offer({ seller: "A", total: "100" }), offer({ seller: "B", total: "100" })], { currency: "NGN" }), {});
  assert.ok(two.ok);
  assert.equal(two.value.answer, "A and B cost the same.");
  assert.equal(two.value.difference, null);
  const three = compareQuotes(reading([offer({ seller: "A", total: "100" }), offer({ seller: "B", total: "100" }), offer({ seller: "C", total: "130" })], { currency: "NGN" }), {});
  assert.ok(three.ok);
  assert.equal(three.value.answer, "A and B cost the same, NGN 30 less than C.");
});

test("an offer that does not mention delivery is counted without it, and the answer says so", () => {
  const out = compareQuotes(reading([
    offer({ seller: "Kola", unitPrice: "450" }), offer({ seller: "Ada", unitPrice: "470", delivery: "0" }),
  ], { currency: "NGN", quantity: 10 }), {});
  assert.ok(out.ok);
  assert.equal(out.value.offers[0]!.breakdown, "NGN 450 × 10, delivery not stated");
  assert.deepEqual(out.value.assumptions, ["Kola did not mention delivery, so none is counted."]);
  assert.equal(out.value.basis, "For 10, delivery counted where stated");
});

test("missing or conflicting details are refused before any answer", () => {
  const two = [offer({ seller: "A", unitPrice: "10" }), offer({ seller: "B", unitPrice: "12" })];
  assert.deepEqual(compareQuotes(reading(two, { quantity: 5 }), {}), { ok: false, code: "needs_currency" });
  assert.deepEqual(compareQuotes(reading(two, { currency: "NGN" }), {}), { ok: false, code: "needs_quantity" });
  assert.deepEqual(compareQuotes(reading([offer({ seller: "A", unitPrice: "10", quantity: 5 }), offer({ seller: "B", unitPrice: "12", quantity: 8 })], { currency: "NGN" }), {}), { ok: false, code: "needs_quantity" });
  assert.deepEqual(compareQuotes(reading([offer({ seller: "A", total: "10", currency: "NGN" }), offer({ seller: "B", total: "12", currency: "USD" })]), {}), { ok: false, code: "mixed_currencies" });
  assert.deepEqual(compareQuotes(reading([offer({ seller: "A", total: "10", currency: "USD" }), offer({ seller: "B", total: "12" })]), { currency: "NGN" }), { ok: false, code: "mixed_currencies" });
  assert.deepEqual(compareQuotes(reading([offer({ seller: "A", total: "10" })], { currency: "NGN" }), {}), { ok: false, code: "not_enough_offers" });
  assert.deepEqual(compareQuotes(reading([offer({ seller: "A" }), offer({ seller: "B" })], { currency: "NGN" }), {}), { ok: false, code: "unreadable_offers" });
  assert.deepEqual(compareQuotes(reading([offer({ seller: "A", total: "ten" }), offer({ seller: "B", total: "12" })], { currency: "NGN" }), {}), { ok: false, code: "unreadable_offers" });
  assert.deepEqual(compareQuotes(reading([offer({ seller: "A", total: "1.00001" }), offer({ seller: "B", total: "12" })], { currency: "NGN" }), {}), { ok: false, code: "price_too_precise" });
});

test("the model's reply is read only when it has the exact shape", () => {
  const good = '```json\n{"item":"boxes","quantity":100,"currency":"NGN","offers":[{"seller":"Kola","unitPrice":"450","quantity":null,"delivery":"3000","total":null,"currency":"NGN"}]}\n```';
  assert.equal(readingFromReply(good)?.offers[0]?.seller, "Kola");
  assert.equal(readingFromReply("Kola is cheaper."), null);
  assert.equal(readingFromReply('{"offers": "two"}'), null);
  assert.equal(readingFromReply('{"item":null,"quantity":-1,"currency":null,"offers":[]}'), null);
});
