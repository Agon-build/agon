import assert from "node:assert/strict";
import test from "node:test";

import { parseQuestion } from "../../src/agon/agents/research/lookup.ts";
import type { CatalogEntry } from "../../src/agon/routing/catalog.ts";
import { EXAMPLES, examplesFrom } from "../../src/agon/routing/examples.ts";

const agent = (name: string, path: string, over: Partial<CatalogEntry> = {}): CatalogEntry => ({
  source: "agon", reference: `agon:${name}`, name, provider: "Agon", category: "1", description: "", url: `https://api.agon.surf/agon/agents/${path}`, method: "POST",
  inputSchema: null, price: 50_000n, payTo: null, network: "arc-testnet", rating: { tier: "verified", score: null }, latencyMs: null, tags: [], ...over,
});
const LEDGER = agent("Ledger", "research/ledger");
const QUOTES = agent("Quote compare", "business/quotes", { category: "9" });

// 2026-12-25 on agon.surf: the home page offered "Compare two quotes" and no agent could take it.
test("an example is offered only while its own agent is", () => {
  assert.deepEqual(examplesFrom([LEDGER]).map((e) => [e.id, e.agent, e.price]), [["arc-block", "Ledger", 50_000n]]);
  assert.deepEqual(examplesFrom([LEDGER, QUOTES]).map((e) => e.id), ["quotes", "arc-block"]);
  assert.deepEqual(examplesFrom([]), []);
});

test("an agent that is not verified, or another service at a look-alike address, does not turn an example on", () => {
  assert.deepEqual(examplesFrom([agent("Quote compare", "business/quotes", { rating: { tier: "listed", score: null } })]), []);
  assert.deepEqual(examplesFrom([agent("Copy", "x", { url: "https://evil.example/agon/agents/business/quotes", source: "circle" })]), []);
  assert.deepEqual(examplesFrom([agent("Other", "business/quotes-2")]), []);
});

test("each example is a request its agent can take", () => {
  const block = EXAMPLES.find((e) => e.id === "arc-block")!;
  assert.deepEqual(parseQuestion(block.request), { kind: "block-tx-count", block: 76_102_336n });
  const quotes = EXAMPLES.find((e) => e.id === "quotes")!;
  assert.ok(quotes.request.length >= 20 && quotes.request.length <= 600);
});
