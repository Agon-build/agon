import assert from "node:assert/strict";
import test from "node:test";

import { CHOICES_COPY, KIND_LABEL, approvalFailureText, askRefusalText, refusalNote, confirmFailureText, failureText, hireHeading, showConfirmError } from "./stage-copy.ts";

test("every refusal a person can hit has a plain sentence", () => {
  assert.equal(askRefusalText("insufficient_balance", "0.30"), "Your agent wallet needs 0.30 for this hire.");
  assert.equal(askRefusalText("over_your_max", "0.3045"), "This costs 0.3045 in total, more than the maximum you set.");
  assert.equal(askRefusalText("terms_required"), "Accept the agent wallet terms to continue.");
  assert.equal(askRefusalText("invalid_question"), "Ask a full question, between 8 and 300 characters.");
  assert.equal(askRefusalText("something_new"), "Agon could not prepare this request. Try again in a moment.");
  assert.equal(confirmFailureText("expired"), "This quote expired. Ask again for a fresh price.");
  assert.equal(confirmFailureText("payment_unknown"), "The payment is still going through. This page updates when it does.");
  assert.equal(failureText("no_market"), "Polymarket has no open market that matches this question.");
  assert.equal(failureText("market_started"), "The market for this already started, so it can no longer be forecast.");
  assert.equal(failureText(null), "The agents could not finish this job.");
  assert.equal(approvalFailureText("wrong_account"), "This approval belongs to a different Agon account. Sign in with the account linked to this chat.");
  // Audit B2: opening the link no longer links the chat, so the page says how to link it.
  assert.equal(approvalFailureText("telegram_not_linked"), "This chat is not connected to an Agon account yet. Open Account, tap Connect Telegram, then tap Start in the bot.");
  assert.deepEqual(Object.keys(KIND_LABEL).sort(), ["data", "fail", "haggle", "hire", "note", "refund"]);
});

test("a market agent's refusal reads as its reason, at quote time and on the job page", () => {
  for (const code of ["market_not_found", "market_closed", "not_yes_no", "not_a_football_market", "market_unavailable", "which_market", "invalid_size", "unknown_side", "unsupported_question", "not_enough_offers", "unreadable_offers", "needs_currency", "mixed_currencies", "needs_quantity", "price_too_precise"]) {
    assert.notEqual(askRefusalText(code), askRefusalText("something_unknown"), code);
    assert.notEqual(failureText(code), failureText("something_unknown"), code);
  }
  assert.match(failureText("market_closed"), /closed/);
  assert.match(failureText("market_closed"), /Nothing was charged/);
});

test("a hire's input shown as a list under the agent's name, a question as the heading", () => {
  assert.deepEqual(hireHeading("a-slug\nb-slug\n\n c-slug ", "Resolution Watch"), { title: "Hire Resolution Watch", lines: ["a-slug", "b-slug", "c-slug"] });
  assert.deepEqual(hireHeading("https://polymarket.com/event/x/y-z-2026", null), { title: "Hire this agent", lines: ["https://polymarket.com/event/x/y-z-2026"] });
  assert.deepEqual(hireHeading("Will BTC close above 120k on Friday?", "Lead"), { title: "Will BTC close above 120k on Friday?", lines: null });
  assert.deepEqual(hireHeading(null, null), { title: null, lines: null });
});

test("'still confirming' gives way once the job has a final outcome", () => {
  assert.equal(showConfirmError("payment_unknown", "paying"), true);
  assert.equal(showConfirmError("payment_unknown", "failed"), false);
  assert.equal(showConfirmError("payment_unknown", "answered"), false);
  assert.equal(showConfirmError("payment_unknown", "refunded"), false);
  assert.equal(showConfirmError("market_closed", "failed"), true, "a refusal stays: it is the reason");
  assert.equal(showConfirmError(null, "paying"), false);
});

test("the choices list says each state plainly, with no em dash and no plus used as a word", () => {
  assert.equal(CHOICES_COPY.loading, "Finding agents for this.");
  assert.equal(CHOICES_COPY.empty, "No agents here yet.");
  assert.equal(CHOICES_COPY.circleDown, "Outside services are not answering right now.");
  assert.equal(askRefusalText("route_expired"), "These choices expired. Search again.");
  for (const line of Object.values(CHOICES_COPY)) assert.ok(!line.includes("—") && !line.includes(" + "), line);
});

test("an outside service that fails before payment is named as the service, never the lead agent", () => {
  for (const code of ["service_unreachable", "service_refused"]) {
    assert.doesNotMatch(askRefusalText(code), /lead agent/i);
    assert.match(askRefusalText(code), /Nothing was charged/);
  }
});

// Audit F4 (2026-11-09): a routed hire read "Approved and paid." before the payment landed.
test("the approval result says paid only once the hire is answered", async () => {
  const { approvalDoneText } = await import("./stage-copy.ts");
  assert.equal(approvalDoneText("over_limit_hire", null), "Approved. Paying.");
  assert.equal(approvalDoneText("over_limit_hire", "paying"), "Approved. Paying.");
  assert.equal(approvalDoneText("over_limit_hire", "answered"), "Approved and paid.");
  assert.match(approvalDoneText("over_limit_hire", "refunded"), /refunded/);
  assert.match(approvalDoneText("over_limit_hire", "failed"), /receipt/);
  assert.equal(approvalDoneText("withdraw", null), "Withdrawal started. It arrives in a few seconds.");
  assert.equal(approvalDoneText("unfreeze", null), "Your wallet is unfrozen.");
});

// Audit B2 follow-up: an approval no longer links the first account that opens it.
test("the Telegram approval note matches the connected-account rule", async () => {
  const { APPROVE_TELEGRAM_NOTE } = await import("./stage-copy.ts");
  assert.doesNotMatch(APPROVE_TELEGRAM_NOTE, /first approval links/i);
  assert.match(APPROVE_TELEGRAM_NOTE, /Connect Telegram/);
});

// Audit H2 (2026-11-09): outside services are paid up front and Agon cannot refund them.
test("outside services say before payment that Agon cannot refund them, and a recent failure is marked", async () => {
  const { OUTSIDE_PAYMENT_NOTE, RECENTLY_FAILED_MARK } = await import("./stage-copy.ts");
  assert.match(OUTSIDE_PAYMENT_NOTE, /cannot refund/);
  assert.match(OUTSIDE_PAYMENT_NOTE, /up front/);
  assert.match(RECENTLY_FAILED_MARK, /no answer/i);
});

test("a service that cannot be paid on Arc is named as the service, not the Lead", async () => {
  const text = askRefusalText("service_terms_mismatch");
  assert.doesNotMatch(text, /lead agent/i);
  assert.match(text, /Nothing was charged/);
});

// 2026-12-27, owner: flag requests Agon must not take, before any agent or price is shown.
test("a request Agon does not take says so and that nothing was charged", () => {
  const text = askRefusalText("not_allowed");
  assert.match(text, /does not take/);
  assert.match(text, /Nothing was charged/);
});

test("a refused request about self-harm adds a line about getting help, and no other area does", () => {
  assert.match(refusalNote("self_harm") ?? "", /someone you trust/);
  assert.equal(refusalNote("fraud"), null);
  assert.equal(refusalNote(undefined), null);
});
