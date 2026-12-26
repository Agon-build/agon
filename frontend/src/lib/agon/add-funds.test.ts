import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { depositMethods, fundingPath, parseAmount, withdrawMethods } from "./add-funds.ts";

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

// 2026-12-26, owner: bank leads, then card, with crypto the optional way below; withdrawing is the same.
test("bank leads and crypto is last, for adding and for taking out", () => {
  const add = (kind: "wagmi" | "circle", testnet: boolean) => depositMethods(fundingPath(kind, testnet), testnet).map((m) => [m.id, m.ready]);
  const out = (kind: "wagmi" | "circle", testnet: boolean) => withdrawMethods(fundingPath(kind, testnet), testnet).map((m) => [m.id, m.ready]);
  assert.deepEqual(add("circle", true), [["bank", true], ["card", true], ["crypto", true]]);
  assert.deepEqual(out("circle", true), [["bank", true], ["crypto", true]]);
  for (const [kind, testnet] of [["wagmi", true], ["circle", false], ["wagmi", false]] as const) {
    assert.deepEqual(add(kind, testnet), [["bank", false], ["card", false], ["crypto", true]]);
    assert.deepEqual(out(kind, testnet), [["bank", false], ["crypto", true]]);
  }
  assert.match(withdrawMethods("circle", true)[0]!.detail, /Practice with test money/);
});

test("the practice steps say so and never ask for bank or card details", () => {
  for (const file of ["AddFunds", "AccountWallet"]) {
    const src = readFileSync(new URL(`../../components/stage/${file}.tsx`, import.meta.url), "utf8");
    assert.match(src, /This is practice/);
    assert.doesNotMatch(src, /cc-number|cc-csc|card number|account number|sort code|IBAN/i);
  }
});
