import test from "node:test";
import assert from "node:assert/strict";

import { checkQuote, EXAMPLE_PROMPT, formatCredits, MODEL_FIXTURES, modelPreviewEnabled, parseModelState, quoteFor, reconcile, tokenCharge } from "./model-preview.ts";

const model = MODEL_FIXTURES[0]!;
const north = model.offers.find((o) => o.id === "north")!;
const lake = model.offers.find((o) => o.id === "lake")!;
const NOW = Date.UTC(2026, 11, 21, 10, 35);

test("the preview is off unless the setting is exactly on", () => {
  assert.equal(modelPreviewEnabled(undefined), false);
  assert.equal(modelPreviewEnabled("ON"), false);
  assert.equal(modelPreviewEnabled(" on "), true);
});

test("the README example arithmetic for North Studio", () => {
  const q = quoteFor(model, north, EXAMPLE_PROMPT, 200, 300, NOW);
  assert.deepEqual([q.input, q.maxReply, q.fee, q.maximum].map(formatCredits), ["0.010", "0.045", "0.005", "0.060"]);
  const r = reconcile(q, 120, "complete", north);
  assert.deepEqual([r.reply, r.charged, r.unused].map(formatCredits), ["0.018", "0.033", "0.027"]);
});

test("the README example arithmetic for Lake Compute, with server precision kept", () => {
  const q = quoteFor(model, lake, EXAMPLE_PROMPT, 200, 300, NOW);
  assert.deepEqual([q.input, q.maxReply, q.maximum].map(formatCredits), ["0.008", "0.036", "0.049"]);
  const r = reconcile(q, 120, "complete", lake);
  assert.deepEqual([r.charged, r.unused].map(formatCredits), ["0.0274", "0.0216"]);
});

test("the charge never exceeds the authorised maximum, even if the provider reports more", () => {
  const q = quoteFor(model, north, EXAMPLE_PROMPT, 200, 300, NOW);
  const r = reconcile(q, 5000, "complete", north);
  assert.ok(r.charged <= q.maximum);
  assert.equal(r.replyTokens, 300);
});

test("a partial reply charges what was used; the waived fee is marked as such", () => {
  const q = quoteFor(model, north, EXAMPLE_PROMPT, 200, 300, NOW);
  const r = reconcile(q, 40, "partial", north);
  assert.equal(r.feeWaived, true);
  assert.equal(formatCredits(r.charged), "0.016");
});

test("a quote cannot pay for a changed request, an old price or more than the balance", () => {
  const q = quoteFor(model, north, EXAMPLE_PROMPT, 200, 300, NOW);
  const same = { text: `  ${EXAMPLE_PROMPT} `, providerId: "north", replyLimit: 300, modelVersion: north.modelVersion };
  assert.equal(checkQuote(q, same, 4_000_000, NOW + 1000), "ok", "whitespace alone is the same request");
  assert.equal(checkQuote(q, { ...same, providerId: "lake" }, 4_000_000, NOW), "changed", "no silent provider switch");
  assert.equal(checkQuote(q, { ...same, replyLimit: 600 }, 4_000_000, NOW), "changed");
  assert.equal(checkQuote(q, { ...same, text: "something else entirely" }, 4_000_000, NOW), "changed");
  assert.equal(checkQuote(q, same, 4_000_000, q.expiresAtMs), "expired");
  assert.equal(checkQuote(q, same, 50_000, NOW), "over_balance");
});

test("an unavailable offer or a model's foreign offer cannot be quoted", () => {
  assert.throws(() => quoteFor(model, { ...north, status: "offline" }, "x", 1, 1, NOW));
  assert.throws(() => quoteFor(MODEL_FIXTURES[1]!, north, "x", 1, 1, NOW));
});

test("rounding is up to the micro credit and inputs must be whole tokens", () => {
  assert.equal(tokenCharge(1, 50_000), 50);
  assert.equal(tokenCharge(3, 333), 1);
  assert.throws(() => tokenCharge(1.5, 1));
});

test("register states open directly; anything else opens the model list", () => {
  assert.equal(parseModelState("partial"), "partial");
  assert.equal(parseModelState("pay-now"), "models");
  assert.equal(parseModelState(null), "models");
});
