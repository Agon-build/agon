import assert from "node:assert/strict";
import test from "node:test";

import { POLYMARKET_AGENTS, hidesListing, visibilityFrom } from "../../src/agon/visibility.ts";
import { withoutHiddenOutside } from "../../src/agon/routing/runtime.ts";
import type { CatalogEntry, RouteSource } from "../../src/agon/routing/catalog.ts";

const API = "https://api.agon.surf";

test("nothing is hidden unless AGON_HIDE_POLYMARKET is on", () => {
  for (const value of [undefined, "", "off", "true", "1"]) {
    const v = visibilityFrom({ AGON_HIDE_POLYMARKET: value });
    assert.equal(v.polymarketHidden, false, String(value));
    assert.equal(v.hiddenCategories.size, 0);
    assert.equal(v.hidesEndpoint(`${API}/agon/agents/lead/forecast`), false);
    assert.equal(v.hidesKey("scout"), false);
    assert.equal(v.hidesOutside({ name: "Polymarket odds", description: "" }), false);
  }
});

test("on, every Polymarket agent's address is hidden, by full address or by path", () => {
  const v = visibilityFrom({ AGON_HIDE_POLYMARKET: " On " });
  assert.equal(v.polymarketHidden, true);
  assert.deepEqual([...v.hiddenCategories], ["prediction"]);
  for (const path of [
    "/agon/agents/lead/forecast",
    "/agon/agents/house/atlas",
    "/agon/agents/house/someone-new",
    "/agon/agents/specialists/pitch",
    "/agon/agents/specialists/scout",
    "/agon/agents/specialists/rules",
    "/agon/agents/specialists/watch",
    "/agon/agents/research/archive",
  ]) {
    assert.equal(v.hidesEndpoint(`${API}${path}`), true, path);
    assert.equal(v.hidesEndpoint(path), true, path);
  }
});

test("on, everyday agents and look-alike addresses stay visible", () => {
  const v = visibilityFrom({ AGON_HIDE_POLYMARKET: "on" });
  for (const path of [
    "/agon/agents/research/ledger",
    "/agon/agents/research/compass",
    "/agon/agents/specialists/scouting",
    "/agon/agents/leader",
    "/agon/shop",
  ]) assert.equal(v.hidesEndpoint(`${API}${path}`), false, path);
  assert.equal(v.hidesEndpoint("https://example.com/agents/writer"), false);
  assert.equal(v.hidesEndpoint("not a url"), false);
});

test("on, Agon keys and outside services are matched", () => {
  const v = visibilityFrom({ AGON_HIDE_POLYMARKET: "on" });
  for (const a of POLYMARKET_AGENTS) assert.equal(v.hidesKey(a.key), true, a.key);
  assert.equal(v.hidesKey("ledger"), false);
  assert.equal(v.hidesOutside({ name: "Market odds", description: "Live Polymarket prices" }), true);
  assert.equal(v.hidesOutside({ name: "Kalshi feed", description: "" }), true);
  assert.equal(v.hidesOutside({ name: "Prediction market data", description: "" }), true);
  assert.equal(v.hidesOutside({ name: "Web search", description: "Search the web" }), false);
});

test("the outside catalog drops hidden services in search and in all, and passes the rest through", async () => {
  const row = (name: string): CatalogEntry => ({
    source: "circle", reference: `circle:${name}`, name, provider: "P", category: "FINANCIAL_ANALYSIS", description: "", url: "https://x.example", method: "POST",
    inputSchema: null, price: 1n, payTo: null, network: "arc", rating: { tier: "unrated", score: null }, latencyMs: null, tags: [],
  });
  const rows = [row("Polymarket odds"), row("Stock quotes")];
  const source: RouteSource & { all(): Promise<CatalogEntry[]> } = { id: "circle", status: () => "ok", search: async () => rows, all: async () => rows };
  const hidden = withoutHiddenOutside(source, visibilityFrom({ AGON_HIDE_POLYMARKET: "on" }));
  assert.deepEqual((await hidden.search({ words: [], agonCategories: [], circleCategories: [] })).map((e) => e.name), ["Stock quotes"]);
  assert.deepEqual((await hidden.all()).map((e) => e.name), ["Stock quotes"]);
  assert.equal(hidden.status(), "ok");
  assert.equal(withoutHiddenOutside(source, visibilityFrom({})), source);
});

test("a listing is hidden by its call address, or by its key when the service file could not be read", () => {
  const on = visibilityFrom({ AGON_HIDE_POLYMARKET: "on" });
  const file = (path: string) => ({ invocation: { endpoint: `${API}${path}` } });
  assert.equal(hidesListing(on, file("/agon/agents/specialists/rules"), null), true);
  assert.equal(hidesListing(on, file("/agon/agents/research/ledger"), "ledger"), false);
  assert.equal(hidesListing(on, undefined, "scout"), true);
  assert.equal(hidesListing(on, undefined, null), false);
  assert.equal(hidesListing(visibilityFrom({}), file("/agon/agents/specialists/rules"), "rules"), false);
});
