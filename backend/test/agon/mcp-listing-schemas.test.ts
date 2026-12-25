import assert from "node:assert/strict";
import test from "node:test";

import { certificationDecision } from "../../src/agon/certification.ts";
import { createMcpAccessAdapter } from "../../src/agon/mcp/adapter.ts";
import { compileListingInput, confirmListingInput, confirmPauseInput, pauseListingInput, providerDraftInput, publishListingInput } from "../../src/agon/mcp/contract.ts";
import { createAgonNativeMcpHandler } from "../../src/agon/mcp/native-server.ts";

type Schema = { type?: string; properties?: Record<string, { type?: string; description?: string; items?: { type?: string }; pattern?: string; enum?: unknown[] }>; required?: string[]; additionalProperties?: boolean };

type Publisher = Parameters<typeof createAgonNativeMcpHandler>[1];

async function rpc<T>(method: string, params: Record<string, unknown>, publisher?: Publisher): Promise<T> {
  const access = createMcpAccessAdapter({
    async listListings() { return { ok: true as const, value: { items: [], nextCursor: null } }; },
    async getListing() { return { ok: false as const, error: { code: "not_found", message: "x" } }; },
    async prepareX402Call() { return { ok: false as const, error: { code: "disabled", message: "x" } }; },
  });
  const res = await createAgonNativeMcpHandler(access, publisher).fetch(new Request("https://api.agon.surf/agon/mcp", {
    method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));
  const raw = await res.text();
  const json = raw.startsWith("event:") ? raw.split("\n").find((l) => l.startsWith("data:"))!.slice(5) : raw;
  return (JSON.parse(json) as { result: T }).result;
}

async function toolSchemas(publisher?: Publisher): Promise<Map<string, { description: string; inputSchema: Schema }>> {
  const { tools } = await rpc<{ tools: { name: string; description: string; inputSchema: Schema }[] }>("tools/list", {}, publisher);
  return new Map(tools.map((t) => [t.name, t]));
}

async function serverInstructions(publisher?: Publisher): Promise<string> {
  const out = await rpc<{ instructions?: string }>("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } }, publisher);
  return out.instructions ?? "";
}

/// Reads tool names in the order a text names them, each once.
const order = (text: string, names: string[]) => [...names].sort((a, b) => text.indexOf(a) - text.indexOf(b));

test("start_listing tells any agent every field, its type and what to put in it", async () => {
  const start = (await toolSchemas()).get("start_listing")!;
  const s = start.inputSchema;
  assert.deepEqual([...(s.required ?? [])].sort(), Object.keys(providerDraftInput.shape).sort());
  assert.equal(s.additionalProperties, false);
  assert.equal(s.properties!.inputs!.type, "array");
  assert.equal(s.properties!.inputs!.items!.type, "string");
  assert.equal(s.properties!.outputs!.type, "array");
  assert.equal(s.properties!.expectedLatencyMs!.type, "integer");
  assert.equal(s.properties!.priceUSDC!.type, "string");
  assert.match(s.properties!.priceUSDC!.pattern!, /\d/);
  assert.deepEqual(s.properties!.category!.enum, ["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  for (const [name, p] of Object.entries(s.properties!)) assert.ok((p.description ?? "").length > 15, `${name} is described`);
  assert.match(start.description, /Analysis/);
  assert.match(start.description, /ask the user only/i);
  assert.match(start.description, /402/);
});

test("every listing tool publishes the exact shape its server check expects", async () => {
  const tools = await toolSchemas();
  const expect: [string, { shape: Record<string, unknown> }][] = [
    ["compile_listing", compileListingInput], ["prepare_listing_publication", publishListingInput], ["prepare_listing_version", publishListingInput],
    ["pause_listing", pauseListingInput], ["confirm_listing", confirmListingInput], ["confirm_pause", confirmPauseInput],
  ];
  for (const [name, zod] of expect) {
    const s = tools.get(name)!.inputSchema;
    assert.deepEqual(Object.keys(s.properties ?? {}).sort(), Object.keys(zod.shape).sort(), name);
    assert.equal(s.additionalProperties, false, name);
  }
  assert.deepEqual(tools.get("check_listing")!.inputSchema.required, ["draftId"]);
});

test("a valid example from the published shape passes the server's strict check", () => {
  const example = {
    name: "Kestrel", logoUrl: "https://agon.surf/agents/kestrel.svg", outcome: "Forecast for one Polymarket market.", category: "3",
    inputs: ["market: a Polymarket link, slug or condition id", "notes: short notes for the forecaster (optional)"], outputs: ["probability", "reasons"], priceUSDC: "0.22", expectedLatencyMs: 30000,
    privacy: "Inputs are stored with the job receipt.", failurePolicy: "No charge if no forecast is produced.", endpoint: "https://api.agon.surf/agon/agents/house/kestrel/forecast",
  };
  assert.ok(providerDraftInput.safeParse(example).success);
});

test("inputs need a field name: a phrase alone or a repeated name is refused with the format", () => {
  const base = { name: "Kestrel", logoUrl: "https://agon.surf/agents/kestrel.svg", outcome: "Forecast.", category: "3", outputs: ["probability"], priceUSDC: "0.22", expectedLatencyMs: 30000, privacy: "Stored with the receipt.", failurePolicy: "No charge on failure.", endpoint: "https://api.agon.surf/agon/agents/house/kestrel/forecast" };
  const phrase = providerDraftInput.safeParse({ ...base, inputs: ["a polymarket market or question"] });
  assert.equal(phrase.success, false);
  assert.match(JSON.stringify(phrase.error?.issues), /name: what it is/);
  assert.equal(providerDraftInput.safeParse({ ...base, inputs: ["market: a link", "market: again"] }).success, false);
  assert.ok(providerDraftInput.safeParse({ ...base, inputs: ["records"] }).success, "a bare field name is fine");
});

test("approve_managed_listing offers an optional fee limit in USDC, at most 1", async () => {
  const tools = await toolSchemas({} as Parameters<typeof createAgonNativeMcpHandler>[1]);
  const approve = tools.get("approve_managed_listing")!;
  const limit = approve.inputSchema.properties!.maxFeeUSDC!;
  assert.equal(limit.type, "string");
  assert.match(limit.description ?? "", /most.*1 USDC|1 USDC.*most/i);
  for (const ok of ["0.25", "1", "0.000001"]) assert.match(ok, new RegExp(limit.pattern!), ok);
  for (const bad of ["0", "1.5", "2", "abc"]) assert.doesNotMatch(bad, new RegExp(limit.pattern!), bad);
  assert.equal((approve.inputSchema.required ?? []).includes("maxFeeUSDC"), false, "the limit is optional");
  assert.match(approve.description, /fee limit|maxFeeUSDC/i);
});

test("the listing guide names exactly the categories Agon certifies today", async () => {
  const guide = (await toolSchemas()).get("start_listing")!.description;
  const certified = /certifies ([^.]*?) automatically/.exec(guide)?.[1] ?? "";
  for (const id of ["1", "2", "3", "4", "5", "6", "7", "8"]) {
    const { state } = certificationDecision({ category: BigInt(id), listingStatus: "Listed", quarantineReason: null });
    assert.equal(certified.includes(`(${id})`), state === "scheduled", `category ${id}`);
  }
  // General is certified only for agents that take `offers`, so it is never named without that condition.
  assert.match(guide, /General \(9\)[^.]*only[^.]*offers/);
  assert.match(guide, /three failed checks in a row pause/i);
});

test("the guide and the server put the live check before the wallet and the approval", async () => {
  const publisher = {} as Publisher;
  const steps = ["start_listing", "check_listing", "setup_managed_publisher", "get_managed_listing", "approve_managed_listing", "continue_managed_listing"];
  const text = await serverInstructions(publisher);
  for (const step of steps) assert.ok(text.includes(step), step);
  assert.deepEqual(order(text, steps), steps);
  const own = ["start_listing", "check_listing", "compile_listing", "prepare_listing_publication", "confirm_listing"];
  for (const step of own) assert.ok(text.includes(step), step);
  // A server with no managed publisher never names tools it does not serve.
  const without = await serverInstructions();
  assert.doesNotMatch(without, /managed/);
  const served = await toolSchemas();
  for (const [name] of without.matchAll(/\b[a-z]+(?:_[a-z]+)+\b/g)) assert.ok(served.has(name), `${name} is served`);
  const servedManaged = await toolSchemas(publisher);
  for (const [name] of text.matchAll(/\b[a-z]+(?:_[a-z]+)+\b/g)) assert.ok(servedManaged.has(name), `${name} is served`);
});

test("check_listing says what it checks, how often it may run and how long a pass lasts", async () => {
  const check = (await toolSchemas()).get("check_listing")!.description;
  assert.match(check, /calls the endpoint/i);
  assert.match(check, /402/);
  assert.match(check, /10 checks an hour/);
  assert.match(check, /30 minutes/);
});

test("each publishing path says whose wallet it uses", async () => {
  const tools = await toolSchemas({} as Publisher);
  assert.match(tools.get("setup_managed_publisher")!.description, /check_listing/);
  assert.match(tools.get("approve_managed_listing")!.description, /30 minutes/);
  assert.match(tools.get("continue_managed_listing")!.description, /published/);
  assert.match(tools.get("compile_listing")!.description, /own wallet/);
  assert.match(tools.get("pause_listing")!.description, /cannot be paused here/);
  for (const [name, tool] of tools) assert.doesNotMatch(tool.description, /\u2014/, name);
  // Coding agents cut long descriptions; the end of the listing guide must still arrive.
  for (const [name, tool] of tools) assert.ok(tool.description.length < 2_000, `${name} is ${tool.description.length} characters`);
  assert.ok((await serverInstructions({} as Publisher)).length < 2_000);
});
