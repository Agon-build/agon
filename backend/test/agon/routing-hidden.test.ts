import assert from "node:assert/strict";
import test from "node:test";
import type { Address } from "viem";

import { agonNetwork } from "../../src/agon/network.ts";
import type { CatalogEntry, RouteSource } from "../../src/agon/routing/catalog.ts";
import type { Intent } from "../../src/agon/routing/intent.ts";
import { createRouter, type RouteRuntime } from "../../src/agon/routing/router.ts";
import { visibilityFrom } from "../../src/agon/visibility.ts";
import { MemoryPaymentsStore } from "./payments-memory-store.ts";

const entry = (over: Partial<CatalogEntry>): CatalogEntry => ({
  source: "agon", reference: "agon:ledger", name: "Ledger", provider: "Agon", category: "1", description: "One fact from the Arc chain",
  url: "https://api.agon.surf/agon/agents/research/ledger", method: "POST", inputSchema: null, price: 50_000n, payTo: null, network: "arc-testnet",
  rating: { tier: "verified", score: null }, latencyMs: 15_000, tags: [], ...over,
});
const LEAD = entry({ reference: "agon:lead", name: "Agon Lead Agent", category: "3", description: "Forecasts a Polymarket market", url: "https://api.agon.surf/agon/agents/lead/forecast", price: 300_000n });

const runtime = (network: "arc-testnet" | "arc"): RouteRuntime => ({
  network: agonNetwork(network),
  quoteHire: async () => ({ ok: false, code: "not_used" }),
  confirmHire: async () => ({ ok: false, code: "not_used" }),
  wallets: { ensure: async () => { throw new Error("not used"); } },
});

/// The router as runtime.ts builds it with AGON_HIDE_POLYMARKET=on: the sources hold only
/// what is still visible, and the Prediction markets category is hidden.
function setup(kind: Intent["kind"], rows: CatalogEntry[]) {
  const calls: string[] = [];
  const src = (id: "agon" | "circle"): RouteSource => ({
    id, status: () => "ok",
    search: async () => rows.filter((r) => r.source === id),
    all: async () => rows.filter((r) => r.source === id),
  });
  const router = createRouter({
    sources: [src("agon"), src("circle")],
    runtimes: { "arc-testnet": runtime("arc-testnet"), arc: runtime("arc") },
    readIntent: async (text) => ({ kind, query: text, values: {} }),
    fill: async () => ({ ok: true as const, input: {} }),
    feeBps: 500, feeMin: 10_000n,
    feeAddress: { "arc-testnet": `0x${"fe".repeat(20)}` as Address, arc: `0x${"ef".repeat(20)}` as Address },
    leadAsk: async () => { calls.push("lead"); return { ok: false, code: "invalid_question" }; },
    store: new MemoryPaymentsStore(),
    approvalUrl: (t) => t,
    leadEntry: async () => LEAD,
    hiddenCategories: visibilityFrom({ AGON_HIDE_POLYMARKET: "on" }).hiddenCategories,
    newId: () => "route-1",
  });
  return { router, calls };
}

test("with Polymarket hidden, Prediction markets is not one of the categories", async () => {
  const { router } = setup("other", [entry({})]);
  const ids = (await router.categories()).map((c) => c.id);
  assert.equal(ids.length, 6);
  assert.ok(!ids.includes("prediction"));
});

test("with Polymarket hidden, a forecast never reaches the Lead, with or without choices", async () => {
  const { router, calls } = setup("forecast", [entry({})]);
  const direct = await router.route("op:x", "Will BTC close above 120k on Friday?", { quoteLead: false });
  assert.notEqual(direct.kind, "lead");
  const web = await router.route("op:x", "Will BTC close above 120k on Friday?", { choices: true });
  assert.ok(web.kind === "choices");
  assert.equal(web.category, "research");
  assert.ok(![...web.groups.ranked, ...web.groups.fresh, ...web.groups.outside].some((c) => c.reference === "agon:lead"));
  assert.deepEqual(calls, []);
});

test("with Polymarket hidden, asking for Prediction markets by name looks in research instead", async () => {
  const { router } = setup("analysis", [entry({})]);
  const out = await router.route("op:x", "check this market for me", { choices: true, category: "prediction" });
  assert.ok(out.kind === "choices");
  assert.equal(out.category, "research");
});

test("with Polymarket hidden, browsing Prediction markets shows nothing and no Lead", async () => {
  const { router } = setup("other", [entry({}), entry({ reference: "agon:scout", category: "3", url: "https://api.agon.surf/agon/agents/specialists/scout" })]);
  const out = await router.browse("op:x", "prediction");
  assert.deepEqual([out.groups.ranked.length, out.groups.fresh.length, out.groups.outside.length], [0, 0, 0]);
});
