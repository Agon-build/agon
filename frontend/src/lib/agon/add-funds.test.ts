import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { depositMethods, fundingPath, parseAmount } from "./add-funds.ts";

test("amounts are positive USDC with at most six decimals and a per-transfer ceiling", () => {
  assert.equal(parseAmount("1"), 1_000_000n);
  assert.equal(parseAmount("0.25"), 250_000n);
  assert.equal(parseAmount(" 2.5 "), 2_500_000n);
  assert.equal(parseAmount("0.000001"), 1n);
  assert.equal(parseAmount("1000"), 1_000_000_000n);
  assert.equal(parseAmount("0"), null);
  assert.equal(parseAmount("-1"), null);
  assert.equal(parseAmount("0.0000001"), null);
  assert.equal(parseAmount("1000.01"), null);
  assert.equal(parseAmount("abc"), null);
  assert.equal(parseAmount(""), null);
});

test("wallet users sign a transfer, Circle wallet users confirm one, others get the address", () => {
  assert.equal(fundingPath("wagmi", true), "wallet");
  assert.equal(fundingPath("circle", true), "circle");
  assert.equal(fundingPath(undefined, true), "address-only");
  assert.equal(fundingPath("wagmi", false), "wallet", "a browser wallet tops up Arc mainnet in one tap");
  assert.equal(fundingPath("circle", false), "address-only", "an email sign-in wallet is on Arc Testnet and cannot fund mainnet");
});

// 2026-12-23, owner: card and bank come first, simulated on test money; crypto is optional.
test("card and bank come first, can be practised only with test money, and crypto is last", () => {
  const ready = (kind: "wagmi" | "circle", testnet: boolean) => depositMethods(fundingPath(kind, testnet), testnet).map((m) => [m.id, m.ready]);
  assert.deepEqual(ready("circle", true), [["card", true], ["bank", true], ["crypto", true]]);
  assert.deepEqual(ready("wagmi", true), [["card", false], ["bank", false], ["crypto", true]]);
  assert.deepEqual(ready("circle", false), [["card", false], ["bank", false], ["crypto", true]]);
  for (const m of depositMethods("circle", true).slice(0, 2)) assert.match(m.detail, /Practice with test money/);
});

test("the practice deposit says so and never asks for card or bank details", () => {
  const src = readFileSync(new URL("../../components/stage/AddFunds.tsx", import.meta.url), "utf8");
  assert.match(src, /This is practice/);
  assert.doesNotMatch(src, /cc-number|cc-csc|card number|account number|sort code|IBAN/i);
});
