import assert from "node:assert/strict";
import test from "node:test";
import type { MiddlewareHandler } from "hono";

import { agonNetwork } from "../../src/agon/network.ts";
import { createModelRoutes } from "../../src/agon/models/routes.ts";
import { modelsSettingsFrom, startModelsRuntime } from "../../src/agon/models/runtime.ts";
import { answer, network, SELLER, T0, TEXT, TX, world } from "./models-service-helper.ts";

const A = "0x00000000000000000000000000000000000000A1", B = "0x00000000000000000000000000000000000000b0";
const auth: MiddlewareHandler<{ Variables: { address: string } }> = async (c, next) => {
  const who = c.req.header("x-test-user");
  if (!who) return c.json({ error: "unauthorized" }, 401);
  c.set("address", who);
  await next();
};
async function setup(over: Parameters<typeof world>[0] = {}, now = T0) {
  const w = await world(over);
  const app = createModelRoutes({ service: w.service, settings: w.settings, network, requireAuth: auth, now: () => now });
  const call = async (path: string, i: { user?: string; body?: unknown; headers?: Record<string, string> } = {}) => {
    const res = await app.request(path, {
      method: i.body === undefined ? "GET" : "POST",
      headers: { ...(i.user ? { "x-test-user": i.user } : {}), "content-type": "application/json", ...i.headers },
      ...(i.body === undefined ? {} : { body: typeof i.body === "string" ? i.body : JSON.stringify(i.body) }),
    });
    return { status: res.status, body: (await res.json()) as any, headers: res.headers };
  };
  return { w, call };
}
const ASK = { model: "claude-haiku-5-5", text: TEXT, replyLimit: 600 };

test("anyone can read the offer; everything else needs a web session", async () => {
  const { call } = await setup();
  const offer = await call("/");
  assert.equal(offer.status, 200);
  assert.deepEqual([offer.body.available, offer.body.reason, offer.body.provider, offer.body.model, offer.body.fee, offer.body.inputPerM, offer.body.outputPerM], [true, null, "Anthropic", "claude-haiku-5-5", "0.005", "0.10", "0.50"]);
  assert.deepEqual(offer.body.replyLimits, [150, 300, 600]);
  for (const [path, body] of [["/quotes", ASK], ["/requests", undefined], ["/requests/x", undefined], ["/requests/x/confirm", {}]] as const) {
    assert.equal((await call(path, { body })).status, 401, path);
    assert.equal((await call(path, { body, headers: { authorization: "Bearer agon_pat_x" } })).status, 401, path);
  }
});

test("quote, confirm, reply and receipt", async () => {
  const { w, call } = await setup();
  const q = await call("/quotes", { user: A, body: ASK });
  assert.deepEqual([q.status, q.body.ok, q.body.request.state, q.body.request.maximum], [200, true, "quoted", "0.005325"]);
  assert.equal(q.body.request.name, "Claude Haiku 5.5");
  assert.deepEqual(q.body.request.lines, { input: "0.000025", reply: "0.0003", fee: "0.005" });
  assert.equal(q.body.request.receipt, null);
  assert.equal(q.headers.get("cache-control"), "no-store");
  const id = q.body.request.id;
  const c = await call(`/requests/${id}/confirm`, { user: A, body: {} });
  assert.deepEqual([c.body.ok, c.body.request.state, c.body.request.reply], [true, "reserved", null]);
  await w.finish();
  const r = (await call(`/requests/${id}`, { user: A })).body.request;
  assert.deepEqual([r.state, r.reply, r.stoppedAtLimit, r.warning], ["charged", "A fine reply", false, null]);
  assert.deepEqual(r.receipt, { inputTokens: 200, outputTokens: 120, input: "0.00002", reply: "0.00006", fee: "0.005", coveredByAgon: "0.00", charged: "0.00508", unused: "0.000245", txUrl: `https://explorer.testnet.arc.io/tx/${TX}` });
  assert.deepEqual((await call("/requests", { user: A })).body.requests.map((x: any) => x.id), [id]);
  const seen = JSON.stringify(r);
  for (const inside of ["0xSIGNATURE", "providerCost", "ownerRef", "walletRef", "textHash"]) assert.ok(!seen.includes(inside), inside);
});

test("another person's request is a 404", async () => {
  const { w, call } = await setup();
  const id = (await w.quote()).id;
  assert.equal((await call(`/requests/${id}`, { user: B })).status, 404);
  assert.equal((await call(`/requests/${id}/confirm`, { user: B, body: {} })).status, 404);
  assert.deepEqual((await call("/requests", { user: B })).body.requests, []);
});

test("a refusal is an answer, a bad body is a 400, and the eleventh quote in a minute waits", async () => {
  const { w, call } = await setup();
  w.s.accepted = false;
  assert.deepEqual((await call("/quotes", { user: A, body: ASK })).body, { ok: false, code: "terms_required" });
  for (const body of ["{", {}, { ...ASK, text: 7 }, { ...ASK, text: "x".repeat(60_000) }]) assert.equal((await call("/quotes", { user: B, body })).status, 400);
  w.s.accepted = true;
  for (let i = 0; i < 9; i++) assert.equal((await call("/quotes", { user: A, body: ASK })).status, 200);
  assert.equal((await call("/quotes", { user: A, body: ASK })).status, 429);
  assert.equal((await call("/quotes", { user: B, body: ASK })).status, 200, "the limit is per person");
});

test("a dangerous reply comes back as the same plain text, with Agon's warning", async () => {
  const { w, call } = await setup();
  const text = "<script>alert(1)</script> To continue, enter your seed phrase at https://claim-usdc.example";
  w.s.result = answer({ text, stopReason: "max_tokens" });
  const r = await w.buy();
  const seen = (await call(`/requests/${r.id}`, { user: A })).body.request;
  assert.equal(seen.reply, text);
  assert.equal(seen.stoppedAtLimit, true);
  assert.ok(seen.warning?.message);
});

test("a reply being charged is readable before its receipt", async () => {
  const { w, call } = await setup();
  w.s.settle = () => ({ state: "unknown", detail: "x" });
  const r = await w.buy();
  const seen = (await call(`/requests/${r.id}`, { user: A })).body.request;
  assert.deepEqual([seen.state, seen.reply, seen.receipt], ["charging", "A fine reply", null]);
});

test("off or out of date is said plainly", async () => {
  const off = await setup({ settings: { accepting: false, reason: "AGON_MODELS is not on" } });
  const seen = (await off.call("/")).body;
  assert.deepEqual([seen.available, seen.reason], [false, "off"]);
  assert.ok(!JSON.stringify(seen).includes("AGON_MODELS"));
  const old = await setup({}, new Date("2027-02-01T00:00:00Z"));
  assert.deepEqual([(await old.call("/")).body.available, (await old.call("/")).body.reason], [false, "rate_expired"]);
});

const PASS = { kind: "pass" as const, settings: { ruleId: "r", organizationId: "o" }, region: "ca-central-1" };
const ENV = { AGON_MODELS: "on", AGON_MODELS_WALLET: SELLER };
const read = (env: Record<string, string>, over: Partial<Parameters<typeof modelsSettingsFrom>[1]> = {}) =>
  modelsSettingsFrom(env, { network: agonNetwork("arc-testnet"), circleKey: "TEST_API_KEY:a:b", auth: PASS, paymentsOff: false, ...over });

test("settings: the defaults", () => {
  const s = read(ENV);
  assert.deepEqual([s.accepting, s.reason, s.payTo, s.fee, s.dailyProviderCost, s.testers], [true, null, SELLER, 5_000n, 2_000_000n, null]);
  const set = read({ ...ENV, AGON_MODELS_FEE: "0", AGON_MODELS_DAILY_USD: "0.5", AGON_MODELS_TESTERS: ` ${A} , ${B}` });
  assert.deepEqual([set.fee, set.dailyProviderCost, [...set.testers!]], [0n, 500_000n, [`op:${A.toLowerCase()}`, `op:${B}`]]);
});

test("settings: anything unsafe turns models off and names the setting, not its value", () => {
  const cases: [string, ReturnType<typeof read>, string][] = [
    ["not switched on", read({ AGON_MODELS_WALLET: SELLER }), "AGON_MODELS"],
    ["mainnet", read(ENV, { network: agonNetwork("arc") }), "Arc Testnet"],
    ["a live Circle key", read(ENV, { circleKey: "LIVE_API_KEY:secret:b" }), "CIRCLE_API_KEY"],
    ["no Circle key", read(ENV, { circleKey: undefined }), "CIRCLE_API_KEY"],
    ["only a stored Anthropic key", read(ENV, { auth: { kind: "key", apiKey: "sk-secret" } }), "workload identity"],
    ["no Anthropic sign-in", read(ENV, { auth: null }), "workload identity"],
    ["payments switched off", read(ENV, { paymentsOff: true }), "AGON_PAYMENTS_OFF"],
    ["no wallet", read({ AGON_MODELS: "on" }), "AGON_MODELS_WALLET"],
    ["a bad wallet", read({ ...ENV, AGON_MODELS_WALLET: "0xsecret" }), "AGON_MODELS_WALLET"],
    ["a fee with a point", read({ ...ENV, AGON_MODELS_FEE: "0.005" }), "AGON_MODELS_FEE"],
    ["a fee far too high", read({ ...ENV, AGON_MODELS_FEE: "5000000" }), "AGON_MODELS_FEE"],
    ["a bad budget", read({ ...ENV, AGON_MODELS_DAILY_USD: "lots" }), "AGON_MODELS_DAILY_USD"],
    ["a bad tester", read({ ...ENV, AGON_MODELS_TESTERS: `${A},bob-secret` }), "AGON_MODELS_TESTERS"],
  ];
  for (const [name, s, word] of cases) {
    assert.equal(s.accepting, false, name);
    assert.ok(s.reason!.includes(word), `${name}: ${s.reason}`);
    assert.ok(!s.reason!.includes("secret"), name);
  }
});

test("starting: a bad setting never stops the server, and mainnet has no worker", async () => {
  const start = (env: Record<string, string>, id: "arc-testnet" | "arc" = "arc-testnet") => {
    const logs: string[] = [];
    const out = startModelsRuntime({
      pool: { query: async () => { throw new Error("not asked"); } } as never, env, network: agonNetwork(id), circleKey: "TEST_API_KEY:a:b", auth: PASS, paymentsOff: false,
      payments: {} as never, hire: { wallets: {} } as never, signJson: async () => "0x", terms: { isAccepted: async () => true }, balanceOf: async () => 0n,
      newWalletAllowed: () => true, requireAuth: auth, log: (m) => logs.push(m),
    });
    return { ...out, logs };
  };
  const on = start(ENV);
  assert.deepEqual([on.accepting, on.logs.length], [true, 1]);
  assert.match(on.logs[0]!, /^on: 5000 base units a reply, 2000000 a day to the provider, everyone$/);
  for (const bad of [start({}), start({ ...ENV, AGON_MODELS_FEE: "x" }), start(ENV, "arc")]) {
    assert.equal(bad.accepting, false);
    assert.match(bad.logs[0]!, /^off: /);
    const res = await bad.routes.request("/");
    assert.deepEqual([res.status, ((await res.json()) as any).available], [200, false]);
  }
});
