import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { ACCOUNT_SCREENS, accountView, balanceDetail, deliveryDetail, moneyTag, opensSignedOut } from "./account-r2.ts";
import type { StageWallet } from "./stage-types.ts";

const wallet: StageWallet = { networkId: "arc-testnet", network: "Arc Testnet", testnet: true, explorer: "https://x", address: "0x1", balance: "4.000000", balanceAtomic: "4000000", perHire: "0.50", daily: "5.00", spentToday: "1.21", leftToday: "3.79", frozen: false };

test("Account opens on its menu, and every older link still opens its part", () => {
  assert.equal(accountView(""), "home");
  assert.equal(accountView("#"), "home");
  assert.equal(accountView("#something-else"), "home");
  for (const id of ["hires", "wallet", "deliveries", "listings", "access", "appearance"]) assert.equal(accountView(`#${id}`), id);
});

test("every Back on Account leads to a real screen", () => {
  for (const s of Object.values(ACCOUNT_SCREENS)) assert.ok(s.back === "" || s.back === "/work" || s.back in ACCOUNT_SCREENS, s.title);
});

test("only help and appearance open before sign-in", () => {
  assert.deepEqual((["home", ...Object.keys(ACCOUNT_SCREENS)] as Parameters<typeof opensSignedOut>[0][]).filter(opensSignedOut), ["help", "appearance"]);
});

test("the balance line names the money, and a failed load is not an empty wallet", () => {
  assert.equal(balanceDetail({ kind: "ready", wallet }), "4.00 test USDC");
  assert.equal(balanceDetail({ kind: "ready", wallet: { ...wallet, networkId: "arc", testnet: false, balance: "0.1" } }), "0.10 USDC");
  assert.equal(balanceDetail({ kind: "ready", wallet: { ...wallet, frozen: true } }), "4.00 test USDC  ·  Spending frozen");
  assert.equal(balanceDetail({ kind: "ready", wallet: { ...wallet, balance: null } }), "Balance not available right now");
  assert.equal(balanceDetail({ kind: "error" }), "Could not be loaded");
  assert.equal(balanceDetail({ kind: "none" }), "Created with your first hire");
});

test("delivery and money labels", () => {
  assert.equal(deliveryDetail({ email: { on: true, address: "a@x.test" }, telegram: { available: true, connected: false } }), "Bell and email");
  assert.equal(moneyTag(wallet), "Test money");
  assert.equal(moneyTag({ testnet: false }), "Real money");
  assert.equal(moneyTag(null), undefined);
});

test("phones can sign out: the header button is desktop only, so Account has one", () => {
  const account = readFileSync(new URL("../../app/account/AccountClient.tsx", import.meta.url), "utf8");
  assert.match(account, /signOut\(\)/);
  assert.match(account, />Sign out</);
});

test("Account moves between screens through the router, so browser Back works after the approval page", () => {
  const account = readFileSync(new URL("../../app/account/AccountClient.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(account, /location\.hash\s*=/);
});
