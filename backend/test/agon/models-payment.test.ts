import assert from "node:assert/strict";
import test from "node:test";
import type { Address, Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { agonNetwork } from "../../src/agon/network.ts";
import { createUsagePayments, PERMIT2, UPTO_PROXY, UptoRefusedError, type SignedPayment } from "../../src/agon/models/usage-payment.ts";

// Circle's openapi/facilitator-service.yaml, read 2026-12-22. /status answers
// { paymentId, status: pending|completed|failed, transaction|null, amount, reason }.
const network = agonNetwork("arc-testnet");
const FACILITATOR = "0x2240278661b83f55D31B2506F77266f6fFd21D55";
const SELLER = "0x2222222222222222222222222222222222222222" as Address;
const TX = `0x${"66".repeat(32)}` as Hex;
const account = privateKeyToAccount(generatePrivateKey()); // thrown away, never funded
const supported = (over: { kind?: object | null; signers?: string[] } = {}) => ({
  kinds: over.kind === null ? [] : [{ scheme: "upto", network: network.caip2, asset: network.usdc, extra: { name: "USDC", version: "2", assetTransferMethod: "permit2", facilitatorAddress: FACILITATOR }, ...over.kind }],
  signers: { [network.caip2]: over.signers ?? [FACILITATOR] },
});

type Answer = { status?: number; body?: unknown; text?: string; throws?: Error };
function setup(answers: Record<string, Answer[]>, read: (args: any) => unknown = () => 0n) {
  const calls: { path: string; body: string | null }[] = [];
  const signed: string[] = [];
  const usage = createUsagePayments({
    network, apiKey: "TEST_API_KEY:id:secret", now: () => new Date(), wait: async () => {},
    readContract: async (args) => read(args),
    signJson: async (_wallet, json) => { signed.push(json); return account.signTypedData(JSON.parse(json)); },
    fetch: (async (url: string, init?: RequestInit) => {
      const path = String(url).replace("https://api.circle.com/v1/facilitator/x402", "");
      calls.push({ path, body: (init?.body as string) ?? null });
      const queue = answers[path.startsWith("/status/") ? "/status" : path] ?? [];
      const a = queue.length > 1 ? queue.shift()! : queue[0];
      if (!a) throw new Error(`unexpected call ${path}`);
      if (a.throws) throw a.throws;
      return new Response(a.text ?? JSON.stringify(a.body), { status: a.status ?? 200 });
    }) as typeof fetch,
  });
  return { usage, calls, signed };
}
const signOne = async (s: ReturnType<typeof setup>, maximum = 5_325n) =>
  s.usage.sign({ walletId: "w", address: account.address, terms: await s.usage.terms({ payTo: SELLER, maximum }) });

test("terms carry the maximum and Circle's current facilitator", async () => {
  const { usage } = setup({ "/supported": [{ body: supported() }] });
  const t = await usage.terms({ payTo: SELLER, maximum: 5_325n });
  assert.deepEqual([t.scheme, t.network, t.amount, t.asset, t.payTo, t.maxTimeoutSeconds, t.extra.facilitatorAddress], ["upto", "eip155:5042002", "5325", network.usdc, SELLER, 300, FACILITATOR]);
});

test("terms refuse a missing scheme, another asset, or a facilitator Circle does not list", async () => {
  for (const body of [supported({ kind: null }), supported({ kind: { asset: SELLER } }), supported({ signers: [SELLER] })]) {
    await assert.rejects(setup({ "/supported": [{ body }] }).usage.terms({ payTo: SELLER, maximum: 1n }));
  }
});

test("signs exactly two documents, both for the maximum", async () => {
  const s = setup({ "/supported": [{ body: supported() }] });
  const { payment, nonce, deadline } = await signOne(s);
  const docs = s.signed.map((j) => JSON.parse(j));
  assert.deepEqual(docs.map((d) => d.primaryType).sort(), ["Permit", "PermitWitnessTransferFrom"]);
  const max = docs.find((d) => d.primaryType === "PermitWitnessTransferFrom").message;
  assert.deepEqual([max.permitted.amount, max.spender, max.witness.to], ["5325", UPTO_PROXY, SELLER]);
  assert.equal(docs.find((d) => d.primaryType === "Permit").message.value, "5325");
  assert.equal(nonce, BigInt(payment.payload.permit2Authorization.nonce));
  assert.equal(Math.floor(deadline.getTime() / 1000), Number(payment.payload.permit2Authorization.deadline));
  assert.match((payment.extensions["payment-identifier"] as any).info.id, /^pay_[0-9a-f]{24}$/);
  assert.deepEqual(JSON.parse(JSON.stringify(payment)), payment, "it can be stored and sent again unchanged");
});

test("terms changed after the quote never reach the wallet", async () => {
  const s = setup({ "/supported": [{ body: supported() }] });
  const terms = await s.usage.terms({ payTo: SELLER, maximum: 5_325n });
  await assert.rejects(s.usage.sign({ walletId: "w", address: account.address, terms: { ...terms, maxTimeoutSeconds: 86_400 as never } }), UptoRefusedError);
  assert.equal(s.signed.length, 0);
});

test("verify passes Circle's answer through", async () => {
  const good = setup({ "/supported": [{ body: supported() }], "/verify": [{ body: { isValid: true, payer: account.address } }] });
  const { payment } = await signOne(good);
  assert.deepEqual(await good.usage.verify(payment), { ok: true });
  const bad = setup({ "/verify": [{ body: { isValid: false, invalidReason: "insufficient_funds" } }] });
  assert.deepEqual(await bad.usage.verify(payment), { ok: false, reason: "insufficient_funds" });
  assert.equal((await setup({ "/verify": [{ status: 500, body: {} }] }).usage.verify(payment)).ok, false);
});

const stored = { x402Version: 2, resource: { url: "u", description: "d", mimeType: "m" }, accepted: { amount: "5325" }, payload: { signature: "0xaa", permit2Authorization: { nonce: "7", deadline: "9" } }, extensions: { "payment-identifier": { info: { id: "pay_1" } } } } as unknown as SignedPayment;
const settleWith = (a: Answer) => setup({ "/settle": [a] }).usage.settle(stored, 5_080n);

test("settle reads success only when the amount and hash are right", async () => {
  assert.deepEqual(await settleWith({ body: { success: true, transaction: TX, amount: "5080" } }), { state: "completed", txHash: TX, amount: 5_080n });
  assert.equal((await settleWith({ body: { success: true, transaction: TX, amount: "5325" } })).state, "unknown");
  assert.equal((await settleWith({ body: { success: true, transaction: "", amount: "5080" } })).state, "unknown");
});

test("settle tells pending, refused and unknown apart", async () => {
  const pending = { success: false, errorReason: "settlement_pending", extensions: { "settlement-status": { status: "pending", paymentId: "5b3f6c1e-9d2a-4f08-b1c7-2e9a14d0c3aa" } } };
  assert.deepEqual(await settleWith({ body: pending }), { state: "pending", paymentId: "5b3f6c1e-9d2a-4f08-b1c7-2e9a14d0c3aa" });
  assert.deepEqual(await settleWith({ body: { success: false, errorReason: "insufficient_funds" } }), { state: "failed", reason: "insufficient_funds" });
  for (const status of [400, 422]) assert.equal((await settleWith({ status, body: { message: "bad" } })).state, "failed");
  for (const status of [401, 429, 500, 502]) assert.equal((await settleWith({ status, body: {} })).state, "unknown", String(status));
  assert.equal((await settleWith({ throws: new Error("timeout") })).state, "unknown");
  assert.equal((await settleWith({ text: "<html>" })).state, "unknown");
  assert.equal((await settleWith({ body: {} })).state, "unknown");
});

test("a repeat settle sends the same bytes; only a 503 is tried again", async () => {
  const s = setup({ "/settle": [{ status: 503, body: {} }, { body: { success: true, transaction: TX, amount: "5080" } }] });
  assert.equal((await s.usage.settle(stored, 5_080n)).state, "completed");
  await s.usage.settle(stored, 5_080n);
  assert.equal(s.calls.length, 3);
  assert.equal(new Set(s.calls.map((c) => c.body)).size, 1);
  const sent = JSON.parse(s.calls[0]!.body!);
  assert.equal(sent.paymentRequirements.amount, "5080");
  assert.equal(sent.paymentPayload.accepted.amount, "5325");
  const down = setup({ "/settle": [{ status: 503, body: {} }] });
  assert.equal((await down.usage.settle(stored, 5_080n)).state, "unknown");
  assert.equal(down.calls.length, 4);
});

test("status maps Circle's three answers", async () => {
  const ask = (body: object, status = 200) => setup({ "/status": [{ status, body }] }).usage.status("5b3f6c1e-9d2a-4f08-b1c7-2e9a14d0c3aa");
  assert.deepEqual(await ask({ status: "completed", transaction: TX, amount: "5080" }), { state: "completed", txHash: TX, amount: 5_080n });
  assert.equal((await ask({ status: "pending" })).state, "pending");
  assert.deepEqual(await ask({ status: "failed", reason: null }), { state: "failed", reason: "failed" });
  assert.equal((await ask({}, 404)).state, "unknown");
});

test("a used signature shows in Permit2's bitmap", async () => {
  // Bit 5 of word 2: number 517 was used, 518 was not (checked live on Arc, 2026-12-22).
  const read = (args: any) => { assert.equal(args.address, PERMIT2); assert.equal(args.args[1], 2n); return 1n << 5n; };
  const { usage } = setup({}, read);
  assert.equal(await usage.signatureUsed(account.address, 517n), true);
  assert.equal(await usage.signatureUsed(account.address, 518n), false);
  assert.equal(await setup({}, () => { throw new Error("rpc"); }).usage.signatureUsed(account.address, 517n), null);
});
