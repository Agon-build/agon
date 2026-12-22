import assert from "node:assert/strict";
import test from "node:test";

import type { ProviderResult } from "../../src/agon/models/provider.ts";
import { ALICE, answer, BOB, SELLER, T0, TEXT, TX, world } from "./models-service-helper.ts";

type World = Awaited<ReturnType<typeof world>>;

test("a finished reply is charged for what it used", async () => {
  const w = await world();
  const r = await w.buy();
  assert.deepEqual([r.state, r.charge, r.txHash, r.reply, r.stopReason], ["charged", 5_080n, TX, "A fine reply", "end_turn"]);
  assert.deepEqual([r.providerCost, r.payment, r.reason], [80n, null, null]);
  assert.equal(await w.spent(), 5_080n);
  assert.deepEqual(w.settled, [5_080n]);
  assert.deepEqual(w.ran, [{ model: "claude-haiku-5-5", text: TEXT, maxTokens: 600 }], "the exact text, once");
});

test("a reply stopped at the chosen length is charged and keeps the reason", async () => {
  const w = await world();
  w.s.result = answer({ stopReason: "max_tokens", outputTokens: 600 });
  const r = await w.buy();
  assert.deepEqual([r.state, r.charge, r.stopReason, await w.spent()], ["charged", 5_320n, "max_tokens", 5_320n]);
});

test("more input than counted never passes the maximum", async () => {
  const w = await world();
  w.s.result = answer({ inputTokens: 900, outputTokens: 600 });
  const r = await w.buy();
  assert.deepEqual([r.charge, r.providerCost], [5_325n, 390n]);
});

const free: [string, (w: World) => void, string, number, bigint][] = [
  ["declined with no text", (w) => { w.s.result = answer({ stopReason: "refusal", text: "", outputTokens: 0 }); }, "declined", 1, 20n],
  ["declined part way", (w) => { w.s.result = answer({ stopReason: "refusal", text: "half" }); }, "declined", 1, 80n],
  ["a blank reply", (w) => { w.s.result = answer({ text: " \n" }); }, "no_reply", 1, 80n],
  ["a stop reason Agon does not know", (w) => { w.s.result = answer({ stopReason: "pause_turn" }); }, "no_reply", 1, 80n],
  ["no stop reason", (w) => { w.s.result = answer({ stopReason: null }); }, "no_reply", 1, 80n],
  ["the provider failed and may bill", (w) => { w.s.result = { kind: "error", billed: "unknown", detail: "http_500" }; }, "provider_failed", 1, 325n],
  ["the provider refused the call", (w) => { w.s.result = { kind: "error", billed: "no", detail: "http_400" }; }, "provider_failed", 1, 0n],
  ["the wallet would not sign", (w) => { w.s.signFails = true; }, "payment_setup_failed", 0, 0n],
  ["Circle would not accept the payment", (w) => { w.s.verify = { ok: false, reason: "insufficient_funds" }; }, "payment_setup_failed", 0, 0n],
];
for (const [name, arrange, reason, calls, cost] of free) {
  test(`costs nothing: ${name}`, async () => {
    const w = await world();
    arrange(w);
    const r = await w.buy();
    assert.deepEqual([r.state, r.reason, r.reply, r.txHash, r.payment], ["not_charged", reason, null, null, null]);
    assert.equal(r.providerCost, cost);
    assert.equal(await w.spent(), 0n, "the daily limit is released");
    assert.equal(w.ran.length, calls);
    assert.equal(w.settled.length, 0);
  });
}

test("while the charge settles, the reply is readable and the maximum stays reserved", async () => {
  const w = await world();
  w.s.settle = () => ({ state: "pending", paymentId: "pid" });
  const r = await w.buy();
  assert.deepEqual([r.state, r.reply, r.charge, r.paymentId, await w.spent()], ["charging", "A fine reply", 5_080n, "pid", 5_325n]);
  w.s.settle = (amount) => ({ state: "completed", txHash: TX, amount });
  await w.service.charge(r);
  assert.deepEqual([(await w.store.get(r.id))!.state, await w.spent()], ["charged", 5_080n]);
});

test("a hire that empties the wallet meanwhile: the reply is kept and costs nothing", async () => {
  const w = await world();
  w.s.settle = () => ({ state: "failed", reason: "insufficient_funds" });
  const r = await w.buy();
  assert.deepEqual([r.state, r.reason, r.reply, await w.spent()], ["not_charged", "payment_failed", "A fine reply", 0n]);
});

test("a refusal after the money moved is not called free", async () => {
  const w = await world();
  w.s.settle = () => ({ state: "failed", reason: "permit2_invalid_nonce" });
  w.s.used = true;
  const r = await w.buy();
  assert.deepEqual([r.state, r.charge, r.txHash, await w.spent()], ["charged", 5_080n, null, 5_080n]);
  const blind = await world();
  blind.s.settle = w.s.settle;
  blind.s.used = null;
  assert.equal((await blind.buy()).state, "charging", "unread is unknown");
});

test("two taps run it once", async () => {
  const w = await world();
  const q = await w.quote();
  const both = await Promise.all([w.service.confirm(ALICE, q.id), w.service.confirm(ALICE, q.id)]);
  assert.ok(both.every((c) => c.ok && c.request.id === q.id));
  await w.finish();
  const later = await w.service.confirm(ALICE, q.id);
  assert.ok(later.ok && later.request.state === "charged");
  await w.finish();
  assert.deepEqual([w.ran.length, w.settled.length, await w.spent()], [1, 1, 5_080n]);
});

test("a second request waits for the first", async () => {
  const w = await world();
  const a = await w.quote(), b = await w.quote();
  assert.ok((await w.service.confirm(ALICE, a.id)).ok);
  assert.deepEqual(await w.service.confirm(ALICE, b.id), { ok: false, code: "busy" });
  await w.finish();
  assert.ok((await w.service.confirm(ALICE, b.id)).ok);
});

test("an answer that comes after the request was closed is dropped", async () => {
  const w = await world();
  const q = await w.quote();
  w.s.result = async (): Promise<ProviderResult> => { await w.service.close((await w.store.get(q.id))!, "interrupted"); return answer(); };
  await w.service.confirm(ALICE, q.id);
  await w.finish();
  const r = (await w.store.get(q.id))!;
  assert.deepEqual([r.state, r.reason, r.reply, w.settled.length, await w.spent()], ["not_charged", "interrupted", null, 0, 0n]);
});

test("a new person meets the terms first and nothing reaches Anthropic", async () => {
  const w = await world({ wallet: false });
  w.s.accepted = false;
  assert.deepEqual(await w.service.quote(ALICE, { model: "claude-haiku-5-5", text: TEXT, replyLimit: 150 }), { ok: false, code: "terms_required" });
  assert.equal(w.counted.length, 0);
  w.s.accepted = true;
  const q = await w.quote();
  w.s.newWallets = false;
  assert.deepEqual(await w.service.confirm(ALICE, q.id), { ok: false, code: "new_wallets_paused" });
  w.s.newWallets = true;
  assert.ok((await w.service.confirm(ALICE, q.id)).ok, "the wallet is made on the first confirm");
});

test("the text is checked before it is sent", async () => {
  const w = await world();
  const ask = (text: unknown, replyLimit = 150, model = "claude-haiku-5-5") => w.service.quote(ALICE, { model, text: text as string, replyLimit });
  for (const bad of ["", "  \n ", "a\u0000b", "a\ud800b", 7]) assert.deepEqual(await ask(bad), { ok: false, code: "invalid_text" });
  assert.deepEqual(await ask("x".repeat(12_001)), { ok: false, code: "text_too_long" });
  assert.deepEqual(await ask("hi", 151), { ok: false, code: "invalid_reply_limit" });
  assert.deepEqual(await ask("hi", 150, "claude-opus-5-6"), { ok: false, code: "unknown_model" });
  assert.equal(w.counted.length, 0);
  w.s.tokens = 4_001;
  assert.deepEqual(await ask("x".repeat(12_000)), { ok: false, code: "text_too_long" });
  w.s.countFails = true;
  assert.deepEqual(await ask("hi"), { ok: false, code: "count_failed" });
  assert.equal(w.store.rows.size, 0);
});

test("the quote says what it is bound to", async () => {
  const w = await world();
  const q = await w.quote();
  assert.deepEqual([q.state, q.inputBound, q.replyLimit, q.maximum, q.fee, q.text], ["quoted", 250, 600, 5_325n, 5_000n, TEXT]);
  assert.equal(q.quoteExpiresAt.getTime() - T0.getTime(), 300_000);
  assert.match(q.textHash, /^0x[0-9a-f]{64}$/);
  w.advance(300);
  assert.deepEqual(await w.service.confirm(ALICE, q.id), { ok: false, code: "expired" });
});

test("another person's request does not exist", async () => {
  const w = await world();
  const q = await w.quote();
  assert.deepEqual(await w.service.confirm(BOB, q.id), { ok: false, code: "not_found" });
  assert.equal(await w.service.get(BOB, q.id), null);
  assert.deepEqual(await w.service.list(BOB), []);
});

test("wallet limits stop it before it starts", async () => {
  const cases: [string, (w: World) => Promise<void> | void, string][] = [
    ["frozen", async (w) => { await w.payments.updateBudgetWallet(ALICE, "arc-testnet", { frozen: true }); }, "frozen"],
    ["per hire", async (w) => { await w.payments.updateBudgetWallet(ALICE, "arc-testnet", { perHireCap: 5_324n }); }, "over_per_hire"],
    ["short", (w) => { w.s.balance = 5_324n; }, "low_balance"],
    ["unreadable", (w) => { w.s.balance = null; }, "balance_unknown"],
    ["already promised elsewhere", async (w) => {
      w.s.balance = 10_000n;
      await w.payments.reserveSpend({ walletRef: `budget:${ALICE}`, idempotencyKey: "hire:1", network: "arc-testnet", amount: 4_676n, payee: SELLER, jobId: null, perPaymentCap: 500_000n, dailyCap: 2_000_000n, now: T0 });
    }, "low_balance"],
  ];
  for (const [name, arrange, code] of cases) {
    const w = await world();
    const q = await w.quote();
    await arrange(w);
    assert.deepEqual(await w.service.confirm(ALICE, q.id), { ok: false, code }, name);
    assert.equal((await w.store.get(q.id))!.state, "quoted", `${name}: the quote can still be used`);
    assert.equal(w.jobs.length, 0);
  }
});

test("over the daily limit is refused, and does not count as an uncharged request", async () => {
  const w = await world();
  await w.payments.updateBudgetWallet(ALICE, "arc-testnet", { dailyCap: 5_324n });
  const q = await w.quote();
  assert.deepEqual(await w.service.confirm(ALICE, q.id), { ok: false, code: "over_daily" });
  const r = (await w.store.get(q.id))!;
  assert.deepEqual([r.state, r.reason, r.providerCost, r.dispatchedAt, w.jobs.length], ["not_charged", "over_daily", 0n, null, 0]);
});

test("switched off, or for testers only", async () => {
  const off = await world({ settings: { accepting: false } });
  assert.deepEqual(await off.service.quote(ALICE, { model: "claude-haiku-5-5", text: "hi", replyLimit: 150 }), { ok: false, code: "off" });
  const w = await world({ settings: { testers: new Set([ALICE]) } });
  assert.deepEqual(await w.service.quote(BOB, { model: "claude-haiku-5-5", text: "hi", replyLimit: 150 }), { ok: false, code: "testers_only" });
  assert.equal((await w.buy()).state, "charged");
});

test("the provider budget and the uncharged limit reach the person", async () => {
  const w = await world({ settings: { dailyProviderCost: 324n } });
  assert.deepEqual(await w.service.confirm(ALICE, (await w.quote()).id), { ok: false, code: "provider_budget" });
  const u = await world();
  u.s.result = { kind: "error", billed: "no", detail: "http_400" };
  for (let i = 0; i < 10; i++) await u.buy();
  assert.deepEqual(await u.service.confirm(ALICE, (await u.quote()).id), { ok: false, code: "uncharged_limit" });
});

test("no text, reply or signature reaches the log", async () => {
  for (const settle of [undefined, () => ({ state: "failed" as const, reason: "insufficient_funds" })]) {
    const w = await world();
    if (settle) w.s.settle = settle;
    await w.buy();
    w.s.signFails = true;
    await w.buy();
    const log = w.logs.join("\n");
    assert.ok(log.length > 0);
    for (const secret of [TEXT, "مرحبا", "A fine reply", "0xSIGNATURE"]) assert.ok(!log.includes(secret));
  }
});
