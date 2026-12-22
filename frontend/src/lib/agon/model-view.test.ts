import assert from "node:assert/strict";
import test from "node:test";

import { MAX_CHARS, pollDelay, quoteExpired, refusalLine, REFUSALS, screenFor, stepFrom, textProblem, troubleLine, WAITING_STATES } from "./model-view.ts";
import type { ModelRequestView } from "./model-api.ts";

const reply = (over: Partial<ModelRequestView> = {}): ModelRequestView => ({
  id: "9f2c4a10-0000-4000-8000-000000000001", state: "charged", reason: null, model: "claude-haiku-5-5", name: "Claude Haiku 5.5", provider: "Anthropic",
  replyLimit: 300, maximum: "0.005175", expiresAt: "2026-12-22T12:05:00.000Z", lines: { input: "0.000025", reply: "0.00015", fee: "0.005" },
  reply: "A fine reply", stoppedAtLimit: false, warning: null, receipt: null, createdAt: "2026-12-22T12:00:00.000Z", ...over,
});
const ended = (reason: string, over: Partial<ModelRequestView> = {}) => screenFor(reply({ state: "not_charged", reason, reply: null, ...over }));

test("each outcome says what happened and whether it cost anything", () => {
  const line = (r: Partial<ModelRequestView>) => screenFor(reply(r)).line;
  assert.equal(line({}), null);
  assert.equal(line({ stoppedAtLimit: true }), "Stopped at your limit");
  assert.equal(line({ reply: null }), "Agon deletes replies after 30 days.");
  assert.equal(line({ state: "answered" }), "Confirming your payment");
  assert.equal(line({ state: "charging" }), "Confirming your payment");
  assert.equal(ended("declined").line, "The model declined this request. You weren't charged.");
  assert.equal(ended("no_reply").line, "No reply came back. You weren't charged.");
  assert.equal(ended("provider_failed").line, "The model didn't answer. You weren't charged.");
  assert.equal(ended("interrupted").line, "The model didn't answer. You weren't charged.");
  assert.equal(ended("payment_setup_failed").line, "We couldn't set up the payment. Nothing was sent to run.");
  assert.equal(ended("payment_failed", { reply: "kept" }).line, "You weren't charged.");
  assert.equal(ended("over_daily").line, "Above your limit. Nothing was charged.");
  assert.equal(ended("over_per_hire").line, "Above your limit. Nothing was charged.");
  assert.equal(ended("something_new").line, "This request ended. You weren't charged.");
});

test("tone follows the outcome, never a claim of payment while it is unconfirmed", () => {
  assert.equal(screenFor(reply()).tone, "ok");
  for (const state of WAITING_STATES) assert.equal(screenFor(reply({ state })).tone, "waiting", state);
  assert.equal(ended("declined").tone, "attention");
  assert.equal(ended("payment_failed", { reply: "kept" }).title, "Your reply");
  assert.equal(screenFor(reply({ state: "running", reply: null })).title, "Writing your reply");
  assert.equal(screenFor(reply({ state: "expired", reply: null })).title, "Quote expired");
});

test("every refusal has its own line", () => {
  const lines = REFUSALS.map(refusalLine);
  assert.equal(REFUSALS.length, 20);
  assert.equal(new Set(lines).size, REFUSALS.length);
  const fallback = "That didn't work. Nothing was charged.";
  assert.ok(!lines.includes(fallback));
  for (const l of lines) assert.ok(!/[—_]| \+ /.test(l), l);
  for (const code of ["who_knows", "toString", ""]) assert.equal(refusalLine(code), fallback);
});

test("a lost session keeps the text and says so", () => {
  assert.equal(troubleLine("unauthorized"), "Your sign-in ended. Copy your text, then sign in again.");
  assert.notEqual(troubleLine("network_unavailable"), troubleLine("rate_limited"));
  assert.equal(troubleLine("anything"), "Agon couldn't do that just now. Try again in a moment.");
});

test("the text is checked before it is sent anywhere", () => {
  assert.equal(textProblem("  \n "), "Write your request first.");
  assert.equal(textProblem("hi"), null);
  assert.equal(textProblem("x".repeat(MAX_CHARS)), null);
  assert.equal(textProblem("x".repeat(MAX_CHARS + 1)), "That's 12,001 characters. The most is 12,000.");
});

test("the page is read from the address, and a price step without a price goes back to writing", () => {
  assert.equal(stepFrom(null, false), "offer");
  assert.equal(stepFrom("write", false), "write");
  assert.equal(stepFrom("review", false), "write");
  assert.equal(stepFrom("review", true), "review");
  assert.equal(stepFrom("funds", false), "write");
  assert.equal(stepFrom("funds", true), "funds");
  assert.equal(stepFrom("signin", false), "offer");
  assert.equal(stepFrom("terms", false), "terms");
  assert.equal(stepFrom("<script>", true), "offer");
});

test("a price stops being usable at its expiry", () => {
  const at = Date.parse("2026-12-22T12:05:00.000Z");
  assert.equal(quoteExpired(reply({ state: "quoted" }), at - 1), false);
  assert.equal(quoteExpired(reply({ state: "quoted" }), at), true);
  assert.equal(quoteExpired(reply({ state: "quoted", expiresAt: "nonsense" }), at), true);
});

test("the running page asks every 2 seconds, then slows down, and stops at the end", () => {
  assert.equal(pollDelay("running", 0), 2_000);
  assert.equal(pollDelay("charging", 119_000), 2_000);
  assert.equal(pollDelay("charging", 121_000), 10_000);
  for (const s of ["charged", "not_charged", "expired"] as const) assert.equal(pollDelay(s, 0), null, s);
  assert.equal(pollDelay("quoted", 0), 2_000, "a run whose answer was lost may still start");
});
