import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import pg from "pg";
import type { MiddlewareHandler } from "hono";

import { moneyFor, PostgresMessageCurrencies } from "../../src/agon/deliveries/message-currency.ts";
import { createDeliveryRoutes } from "../../src/agon/deliveries/routes.ts";
import { deliveryForJob } from "../../src/agon/deliveries/summary.ts";
import { runDeliveryTick, type DeliveryDeps, type NewDelivery } from "../../src/agon/deliveries/worker.ts";
import { inUsDollars, messageMoney } from "../../src/agon/stage/message-money.ts";
import { rateReader } from "../../src/agon/stage/rates.ts";

const NOW = new Date("2026-12-26T09:00:00Z");
const NAIRA = { currency: "NGN", perUsd: 1395.7, readAt: "2026-12-26T00:00:00.000Z" };
const TABLE = { result: "success", base_code: "USD", time_last_update_unix: Date.parse(NAIRA.readAt) / 1000, rates: { USD: 1, NGN: 1395.7, EUR: 0.9 } };
const JOB = { jobId: "11111111-2222-3333-4444-555555555555", depth: 0, providerLabel: "Ledger", priceAtomic: 50_000n, network: "arc-testnet" as const, state: "delivered", request: {}, result: { foo: 1 } };
const OP = `0x${"c3".repeat(20)}`;

const site = new URL("../../../frontend/src/lib/agon/currency.ts", import.meta.url);
test("the server writes money by the same rules as the site", { skip: !existsSync(site) }, () => {
  const read = (u: URL) => readFileSync(u, "utf8").replaceAll("\r\n", "\n");
  assert.equal(read(new URL("../../src/agon/stage/currency.ts", import.meta.url)), read(site));
});

test("a message shows one figure in the person's currency, with the credit; dollars stay as they were", () => {
  const cash = messageMoney(NAIRA);
  assert.equal(cash.show(52_500n), "\u20a673.27");
  assert.equal(cash.inText("Paid 0.0525 USDC to Ada"), "Paid \u20a673.27 to Ada");
  assert.equal(cash.exact("You pay exactly", 52_500n), "You pay exactly $0.0525. $1 is \u20a61,395.70, rate of 26 Dec.");
  assert.equal(cash.credited("Nothing here."), "Nothing here.");
  assert.equal(cash.credited("Paid \u20a673.27."), "Paid \u20a673.27. Rates by exchangerate-api.com.");
  const lines = cash.sum([50_000n, 2_500n], 52_500n);
  const n = (t: string) => Number(t.replace(/[^\d.]/g, ""));
  assert.equal((n(lines.parts[0]!) + n(lines.parts[1]!)).toFixed(2), n(lines.total).toFixed(2));
  const usd = inUsDollars();
  assert.deepEqual([usd.show(50_000n), usd.show("0.30"), usd.exact("x", 1n), usd.credited("$0.05")], ["$0.05", "$0.30", null, "$0.05"]);
});

test("a finished job's email and Telegram use the currency; the bell keeps the figure the site converts", async () => {
  assert.equal(deliveryForJob(JOB, "https://agon.surf", "message", messageMoney(NAIRA))!.body, "It is ready to read on Agon. You paid \u20a669.79 in test money. Rates by exchangerate-api.com.");
  const queued: NewDelivery[] = [];
  const asked: (string | null)[] = [];
  const store = { finishedJobs: async () => [{ ...JOB, buyerRef: `budget:op:${OP}` }], watchAlerts: async () => [], supportReplies: async () => [], enqueue: async (r: NewDelivery[]) => queued.push(...r), due: async () => [] };
  await runDeliveryTick({ store: store as unknown as DeliveryDeps["store"], siteUrl: "https://agon.surf", now: () => NOW, bell: async () => {}, email: async () => {}, telegram: async () => {}, moneyFor: async (op) => { asked.push(op); return messageMoney(NAIRA); } });
  assert.deepEqual(asked, [OP]);
  const body = (c: string) => queued.find((r) => r.channel === c)!.body;
  assert.match(body("bell"), /You paid 0\.05 USDC\.$/);
  assert.match(body("email"), /\u20a669\.79 in test money/);
  assert.equal(body("telegram"), body("email"));
});

test("the rate is read once an hour, and a missing, old or broken rate means dollars", async () => {
  let calls = 0;
  let at = NOW;
  let answer: () => Response = () => Response.json(TABLE);
  const rate = rateReader({ now: () => at, fetchImpl: (async () => { calls += 1; return answer(); }) as typeof fetch });
  assert.deepEqual(await rate("NGN"), NAIRA);
  assert.equal((await rate("EUR")).perUsd, 0.9);
  assert.equal((await rate("USD")).currency, "USD");
  assert.equal((await rate("XXX")).currency, "USD");
  assert.equal(calls, 1);
  answer = () => new Response("busy", { status: 503 });
  at = new Date(NOW.getTime() + 2 * 3_600_000);
  assert.equal((await rate("NGN")).currency, "NGN", "the last good rate still counts for two days");
  await rate("NGN");
  assert.equal(calls, 2, "a failure is not asked again at once");
  at = new Date(NOW.getTime() + 50 * 3_600_000);
  assert.equal((await rate("NGN")).currency, "USD");
  const down = rateReader({ now: () => NOW, fetchImpl: (async () => { throw new Error("offline"); }) as typeof fetch });
  assert.equal((await down("NGN")).currency, "USD");
});

test("someone with no account or a failed lookup gets dollars", async () => {
  const rate = async (c: string | null) => (c === "NGN" ? NAIRA : { currency: "USD", perUsd: 1, readAt: "" });
  assert.equal((await moneyFor({ currencies: { currencyOf: async () => "NGN" }, rate })(OP)).show(50_000n), "\u20a669.79");
  assert.equal((await moneyFor({ currencies: { currencyOf: async () => "NGN" }, rate })(null)).show(50_000n), "$0.05");
  assert.equal((await moneyFor({ currencies: { currencyOf: async () => { throw new Error("db"); } }, rate })(OP)).show(50_000n), "$0.05");
});

test("the site saves the currency for the signed-in account only, and refuses one it does not know", async () => {
  const signedIn: MiddlewareHandler<{ Variables: { address: string } }> = async (c, next) => {
    if (c.req.header("authorization") !== "Bearer ok") return c.json({ error: "unauthorized" }, 401);
    c.set("address", OP.toUpperCase().replace("0X", "0x"));
    await next();
  };
  const saved: unknown[] = [];
  const app = createDeliveryRoutes({ requireAuth: signedIn, links: {} as never, emailOf: async () => null, emailOn: false, botUsername: null, now: () => NOW, currencies: { save: async (...a) => { saved.push(a); } } });
  const post = (body: unknown, token = "ok") => app.request("/currency", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  assert.equal((await post({ currency: "NGN" }, "no")).status, 401);
  assert.equal((await post({ currency: "ngn; drop" })).status, 400);
  assert.equal((await post({ currency: "NGN", picked: true, now: true, operator: "0xother" })).status, 200);
  assert.deepEqual(saved, [[OP, { currency: "NGN", picked: true, now: true }, NOW]]);
});

const url = process.env.TEST_DATABASE_URL;
test("another device on Automatic never undoes a picked currency; a new choice does", { skip: !url }, async () => {
  const pool = new pg.Pool({ connectionString: url });
  try {
    const sql = readFileSync(new URL("../../src/db/schema.sql", import.meta.url), "utf8");
    await pool.query(/create table if not exists agon_message_currencies \([\s\S]*?\n\);/.exec(sql)![0]);
    await pool.query("delete from agon_message_currencies where operator = $1", [OP]);
    const c = new PostgresMessageCurrencies(pool);
    const save = async (currency: string, picked: boolean, now: boolean) => { await c.save(OP, { currency, picked, now }, NOW); return c.currencyOf(OP); };
    assert.equal(await c.currencyOf(OP), null);
    assert.equal(await save("NGN", false, false), "NGN");
    assert.equal(await save("GHS", false, false), "GHS", "Automatic follows the country");
    assert.equal(await save("EUR", true, true), "EUR");
    assert.equal(await save("NGN", false, false), "EUR");
    assert.equal(await save("NGN", false, true), "NGN", "back to Automatic by choice");
    await pool.query("delete from agon_message_currencies where operator = $1", [OP]);
  } finally {
    await pool.end();
  }
});
