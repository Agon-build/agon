import assert from "node:assert/strict";
import test from "node:test";

import { createGrants, grantCapsFrom, ipRangeOf, type GrantCaps } from "../../src/agon/shop/grants.ts";
import { MemoryShopStore } from "./shop-memory-store.ts";

const caps: GrantCaps = { firstBaseUnits: 20_000_000n, dailyBaseUnits: 10_000_000n, perIpRangePerDay: 2, sitePerDay: 200 };
const addr = (n: number) => `0x${n.toString(16).padStart(40, "0")}` as `0x${string}`;
const who = (n: number, ip = `102.89.1.${n}`) => ({ ownerRef: `op:${n}`, email: `user${n}@example.com`, walletAddress: addr(n), ip });

function setup(over: Partial<GrantCaps> = {}, opts: { treasury?: boolean; failTransfer?: boolean } = {}) {
  let clock = new Date("2026-11-26T09:00:00Z");
  const store = new MemoryShopStore(() => clock);
  const sent: { to: string; amount: bigint; key: string }[] = [];
  const transfer = opts.treasury === false ? null : async (to: `0x${string}`, amount: bigint, key: string) => {
    if (opts.failTransfer) throw new Error("circle down");
    sent.push({ to, amount, key });
    return { id: `tx${sent.length}` };
  };
  const grants = createGrants({ store, transfer, caps: { ...caps, ...over }, now: () => clock });
  return { grants, store, sent, advance: (ms: number) => { clock = new Date(clock.getTime() + ms); } };
}

test("settings and their defaults", () => {
  assert.deepEqual(grantCapsFrom({}), caps);
  assert.deepEqual(grantCapsFrom({ AGON_SHOP_GRANT_FIRST: "5000000", AGON_SHOP_GRANT_IP_PER_DAY: "3" }), { ...caps, firstBaseUnits: 5_000_000n, perIpRangePerDay: 3 });
  assert.deepEqual(grantCapsFrom({ AGON_SHOP_GRANT_FIRST: "-1", AGON_SHOP_GRANT_SITE_PER_DAY: "x" }), caps);
});

test("ip ranges", () => {
  assert.equal(ipRangeOf("102.89.1.77"), "102.89.1.0/24");
  assert.equal(ipRangeOf("::ffff:102.89.1.77"), "102.89.1.0/24");
  assert.equal(ipRangeOf("2c0f:f5c0:440:1a2b::1"), "2c0f:f5c0:440::/48");
  assert.equal(ipRangeOf("not an ip"), "unknown");
});

test("the first grant sends 20 test USDC once", async () => {
  const { grants, sent, store } = setup();
  assert.deepEqual(await grants.first(who(1)), { kind: "sent", amount: 20_000_000n });
  assert.equal(sent[0]?.to, addr(1));
  assert.equal(store.grants.length, 1);
  const again = await grants.first(who(1));
  assert.equal(again.kind === "refused" && again.reason, "already");
  assert.equal(sent.length, 1);
});

test("a new email on the same wallet, or the same email on a new wallet, is already granted", async () => {
  const { grants } = setup();
  await grants.first(who(1));
  const sameWallet = await grants.first({ ...who(2), walletAddress: addr(1) });
  assert.equal(sameWallet.kind === "refused" && sameWallet.reason, "already");
  const sameEmail = await grants.first({ ...who(3), email: "USER1@example.com" });
  assert.equal(sameEmail.kind === "refused" && sameEmail.reason, "already");
});

test("ip range cap stops the third grant of the day", async () => {
  const { grants, advance } = setup();
  assert.equal((await grants.first(who(1, "102.89.1.5"))).kind, "sent");
  assert.equal((await grants.first(who(2, "102.89.1.77"))).kind, "sent");
  const third = await grants.first(who(3, "102.89.1.200"));
  assert.equal(third.kind === "refused" && third.reason, "ip_cap");
  assert.equal((await grants.first(who(4, "102.89.2.1"))).kind, "sent");
  advance(24 * 3_600_000 + 1000);
  assert.equal((await grants.first(who(3, "102.89.1.200"))).kind, "sent");
});

test("the site cap holds across all grants of the day", async () => {
  const { grants } = setup({ sitePerDay: 2 });
  await grants.first(who(1, "10.0.1.1"));
  await grants.first(who(2, "10.0.2.1"));
  const third = await grants.first(who(3, "10.0.3.1"));
  assert.equal(third.kind === "refused" && third.reason, "site_cap");
});

test("daily test money: once a day, with the next time", async () => {
  const { grants, advance } = setup();
  assert.deepEqual(await grants.daily(who(1)), { kind: "sent", amount: 10_000_000n });
  advance(3_600_000);
  const soon = await grants.daily(who(1));
  assert.equal(soon.kind === "refused" && soon.reason, "too_soon");
  assert.equal(soon.kind === "refused" && soon.nextAt?.toISOString(), "2026-11-27T09:00:00.000Z");
  advance(23 * 3_600_000);
  assert.equal((await grants.daily(who(1))).kind, "sent");
});

test("no treasury or a failed transfer records nothing", async () => {
  const none = setup({}, { treasury: false });
  const r1 = await none.grants.first(who(1));
  assert.equal(r1.kind === "refused" && r1.reason, "treasury");
  const failing = setup({}, { failTransfer: true });
  const r2 = await failing.grants.first(who(1));
  assert.equal(r2.kind === "refused" && r2.reason, "treasury");
  assert.equal(failing.store.grants.length, 0);
});

test("the transfer key is stable for one account, kind and day", async () => {
  const a = setup({}, {});
  await a.grants.first(who(1));
  const b = setup({}, {});
  await b.grants.first(who(1));
  assert.equal(a.sent[0]?.key, b.sent[0]?.key);
  assert.match(a.sent[0]!.key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  await a.grants.daily(who(1));
  assert.notEqual(a.sent[1]?.key, a.sent[0]?.key);
});
