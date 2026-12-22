import assert from "node:assert/strict";
import test from "node:test";

import { offerFor, rateCardAlerts, REPLY_LIMITS } from "../../src/agon/models/catalog.ts";
import { chargeFor, inputBound, maximumFor, part } from "../../src/agon/models/price.ts";

const HAIKU = { inputPerM: 100_000n, outputPerM: 500_000n };

test("the spec's example: 200 tokens in, up to 600 out, 120 used", () => {
  const m = maximumFor({ counted: 200, replyLimit: 600, rates: HAIKU, fee: 5_000n });
  assert.deepEqual([m.inputBound, m.input, m.reply, m.fee, m.maximum], [250, 25n, 300n, 5_000n, 5_325n]);
  const c = chargeFor({ inputTokens: 200, outputTokens: 120, rates: HAIKU, fee: 5_000n, maximum: m.maximum });
  assert.deepEqual([c.input, c.reply, c.fee, c.charge, c.absorbed], [20n, 60n, 5_000n, 5_080n, 0n]);
});

test("parts round up and zero stays zero", () => {
  assert.equal(part(1, 100_000n), 1n);
  assert.equal(part(11, 100_000n), 2n);
  assert.equal(part(0, 500_000n), 0n);
  assert.throws(() => part(-1, 1n));
  assert.throws(() => part(1.5, 1n));
});

test("the input margin is 50 tokens, then 5% on long text", () => {
  assert.equal(inputBound(1), 51);
  assert.equal(inputBound(1_000), 1_050);
  assert.equal(inputBound(1_001), 1_052);
  assert.equal(inputBound(4_000), 4_200);
});

test("the charge never passes the maximum; Agon covers the rest", () => {
  const c = chargeFor({ inputTokens: 900, outputTokens: 600, rates: HAIKU, fee: 5_000n, maximum: 5_325n });
  assert.deepEqual([c.charge, c.absorbed], [5_325n, 65n]);
});

test("the offer names the creator, exact model, provider and rate card", () => {
  const found = offerFor("claude-haiku-5-5", new Date("2026-12-23T00:00:00Z"));
  assert.ok(found.ok);
  assert.deepEqual(found.offer.rates, HAIKU);
  assert.equal(found.offer.rateVersion, "anthropic-2026-12-22");
  assert.equal(found.offer.provider, "Anthropic");
  assert.equal(found.offer.creator, "Anthropic");
  assert.deepEqual([...REPLY_LIMITS], [150, 300, 600]);
});

test("an old card or an unknown model is unavailable, never another model's price", () => {
  assert.deepEqual(offerFor("claude-haiku-5-5", new Date("2027-01-22T00:00:00Z")), { ok: false, code: "rate_expired" });
  assert.deepEqual(offerFor("claude-opus-5-6", new Date("2026-12-23T00:00:00Z")), { ok: false, code: "unknown_model" });
});

test("operations hears 7 days before the card expires", () => {
  assert.equal(rateCardAlerts(new Date("2027-01-13T00:00:00Z")).length, 0);
  const soon = rateCardAlerts(new Date("2027-01-15T00:00:00Z"));
  assert.equal(soon.length, 1);
  assert.equal(soon[0]!.severity, "warning");
  assert.equal(rateCardAlerts(new Date("2027-01-22T00:00:00Z"))[0]!.severity, "critical");
});
