import assert from "node:assert/strict";
import test from "node:test";
import { privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";

import { createReadQuotes } from "../../src/agon/agents/business/quotes.ts";
import { BUSINESS_AGENTS, businessWalletsFrom, createBusinessRoutes } from "../../src/agon/agents/business/routes.ts";
import { agonNetwork } from "../../src/agon/network.ts";
import { buyExact } from "../../src/agon/payments/exact-buyer.ts";
import { buildTestCase, scoreAnswer } from "../../src/agon/tests/tasks.ts";
import { MemoryPaymentsStore } from "./payments-memory-store.ts";
import { BUYER_KEY, fakeSettler, localSigner, show } from "./x402-test-helpers.ts";

const buyer = privateKeyToAccount(BUYER_KEY);
const network = agonNetwork("arc-testnet");
const json = (body: unknown) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const OFFERS = "Kola: N450 per box, N3,000 delivery. Ada: N470 per box, free delivery. I need 100 boxes.";
const READING = '{"item":"boxes","quantity":100,"currency":"NGN","offers":[{"seller":"Kola","unitPrice":"450","quantity":null,"delivery":"3000","total":null,"currency":"NGN"},{"seller":"Ada","unitPrice":"470","quantity":null,"delivery":"0","total":null,"currency":"NGN"}]}';

function setup(reply: string | null = READING) {
  const store = new MemoryPaymentsStore();
  const settler = fakeSettler();
  const modelCalls: string[] = [];
  const app = createBusinessRoutes({
    network, store,
    sellers: { quotes: { payTo: `0x${"c3".repeat(20)}` as Address, settle: settler.settle } },
    readQuotes: createReadQuotes(async (p) => { modelCalls.push(p.userPrompt); if (reply === null) throw new Error("model down"); return { text: reply }; }, "test-model"),
    callModel: async () => ({ text: "{}" }),
  });
  const fetchImpl = ((url: string, init?: RequestInit) => app.request(url, init)) as typeof fetch;
  const buy = (body: unknown) => buyExact({ url: "http://api.test/quotes", init: json(body), network, maxAmount: BUSINESS_AGENTS.quotes.price, signerFor: () => localSigner(buyer), fetchImpl });
  const ask = async (key: string, body: unknown) => { const res = await app.request(`http://api.test/${key}`, json(body)); return { status: res.status, body: (await res.json().catch(() => null)) as { error?: string; message?: string } | null }; };
  return { buy, ask, settler, modelCalls };
}

test("a paid comparison returns the answer, worked out from one reading of the offers", async () => {
  const s = setup();
  const out = await s.buy({ offers: OFFERS });
  assert.ok(out.ok, show(out));
  const data = out.data as { agent: string; answer: string; basis: string; offers: { seller: string; total: string }[] };
  assert.equal(data.agent, "Quote compare");
  assert.equal(data.answer, "Ada costs NGN 1,000 less.");
  assert.equal(data.basis, "For 100 boxes, including delivery");
  assert.deepEqual(data.offers.map((o) => o.total), ["NGN 48,000", "NGN 47,000"]);
  assert.equal(s.settler.calls.length, 1);
  assert.equal(s.modelCalls.length, 1, "the unpaid check and the paid answer share one reading");
});

test("offers that cannot be compared are refused before payment, and nothing is settled", async () => {
  const s = setup('{"item":null,"quantity":null,"currency":null,"offers":[{"seller":"Kola","unitPrice":"450","quantity":null,"delivery":null,"total":null,"currency":null},{"seller":"Ada","unitPrice":"470","quantity":null,"delivery":"0","total":null,"currency":null}]}');
  const unpaid = await s.ask("quotes", { offers: OFFERS });
  assert.equal(unpaid.status, 422);
  assert.equal(unpaid.body?.error, "needs_currency");
  const withCurrency = await s.ask("quotes", { offers: OFFERS, currency: "NGN" });
  assert.equal(withCurrency.body?.error, "needs_quantity");
  const paid = await s.buy({ offers: OFFERS });
  assert.ok(!paid.ok);
  assert.equal(s.settler.calls.length, 0);
});

test("a complete request is answered 402 with the price before any payment", async () => {
  const s = setup();
  const res = await s.ask("quotes", { offers: OFFERS, currency: "NGN", quantity: 100 });
  assert.equal(res.status, 402);
  assert.equal(s.settler.calls.length, 0);
});

test("a model that is down is a temporary refusal with nothing charged, and is read again next time", async () => {
  const s = setup(null);
  const res = await s.ask("quotes", { offers: OFFERS });
  assert.equal(res.status, 503);
  assert.equal(res.body?.error, "source_unavailable");
  await s.ask("quotes", { offers: OFFERS });
  assert.equal(s.modelCalls.length, 2);
});

test("a malformed request and an unknown agent are refused", async () => {
  const s = setup();
  assert.equal((await s.ask("quotes", { offers: "too short" })).status, 400);
  assert.equal((await s.ask("quotes", { offers: OFFERS, currency: "naira" })).status, 400);
  assert.equal((await s.ask("quotes", { offers: OFFERS, extra: true })).status, 400);
  assert.equal((await s.ask("invoices", { offers: OFFERS })).status, 404);
  assert.equal(s.modelCalls.length, 0);
});

test("the wallet setting takes only known agents", () => {
  assert.deepEqual(businessWalletsFrom({}).wallets, {});
  const good = businessWalletsFrom({ AGON_BUSINESS_WALLETS: JSON.stringify({ quotes: { walletId: "w1", address: `0x${"AB".repeat(20)}` } }) });
  assert.equal(good.problem, null);
  assert.equal(good.wallets.quotes?.address, `0x${"ab".repeat(20)}`);
  assert.match(businessWalletsFrom({ AGON_BUSINESS_WALLETS: JSON.stringify({ writer: { walletId: "w", address: `0x${"ab".repeat(20)}` } }) }).problem ?? "", /AGON_BUSINESS_WALLETS/);
  assert.match(businessWalletsFrom({ AGON_BUSINESS_WALLETS: "nope" }).problem ?? "", /AGON_BUSINESS_WALLETS/);
});

// The free test call goes through the same reading and arithmetic a buyer pays for.
const certify = (id: string, input: unknown) => ({
  protocol: "agon-playground/1", category: "general", task: { id, title: "Quote totals", adversarialPrompt: "x", capability: "quote comparison" },
  input, scope: { listingReference: "public-test", listingVersion: "0" },
});

test("Quote compare answers Agon's quote test for free, and passes it", async () => {
  const s = setup();
  const quote = buildTestCase("9", 0, { family: "quote-totals" })!;
  const res = await s.ask("quotes", certify("quote-totals", quote.input));
  assert.equal(res.status, 200);
  const reply = res.body as unknown as { agent: { name: string }; output: unknown; externalWrites: boolean };
  assert.deepEqual([reply.agent.name, reply.externalWrites], ["Quote compare", false]);
  assert.deepEqual(scoreAnswer(quote, reply.output, { arcChainId: 0, arcBlock: 0n }).notes, []);
  assert.equal(s.settler.calls.length, 0);
  assert.match(s.modelCalls[0]!, /100 boxes/);
});

test("a quote test it cannot read fails as unavailable, and a malformed one is refused", async () => {
  const quote = buildTestCase("9", 0, { family: "quote-totals" })!;
  assert.equal((await setup(null).ask("quotes", certify("quote-totals", quote.input))).status, 502);
  assert.equal((await setup().ask("quotes", certify("quote-totals", { offers: "" }))).status, 400);
});

test("a quantity sent as text is read as a number, because a listing publishes every input as text", async () => {
  for (const quantity of [100, "100", " 100 "]) assert.equal((await setup().ask("quotes", { offers: OFFERS, quantity })).status, 402, String(quantity));
  const out = await setup().buy({ offers: OFFERS, quantity: "1,000" });
  assert.ok(out.ok, show(out));
  assert.equal((out.data as { basis: string }).basis, "For 1000 boxes, including delivery");
  for (const quantity of ["", "ten", "12.5", "0", "-3", "1,00", "9999999999"]) assert.equal((await setup().ask("quotes", { offers: OFFERS, quantity })).status, 400, `"${quantity}"`);
});
