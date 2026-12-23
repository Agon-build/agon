import assert from "node:assert/strict";
import test from "node:test";

import { feeLine, HIRE_EXAMPLES, HIRE_STEPS_RAIL, moneyLine, shortfall } from "./hire-layout.ts";

test("money is named from the record's own network", () => {
  assert.equal(moneyLine("Arc Testnet"), "Test USDC on Arc Testnet");
  assert.equal(moneyLine("Arc mainnet"), "Real USDC on Arc mainnet");
  assert.equal(moneyLine("arc-testnet"), "Test USDC on Arc Testnet");
  assert.equal(moneyLine("arc"), "Real USDC on Arc mainnet");
  assert.equal(moneyLine("Arc"), "Real USDC on Arc mainnet");
});

test("an unknown network is never guessed as test money", () => {
  assert.equal(moneyLine("Base"), null);
  assert.equal(moneyLine(""), null);
});

test("a direct hire shows no routing fee", () => {
  assert.equal(feeLine(true, "0.015"), "None, you picked it");
  assert.equal(feeLine(false, "0.015"), "0.015 USDC (5%)");
  assert.equal(feeLine(false, "0"), "None");
});

test("the rail has four steps", () => assert.deepEqual([...HIRE_STEPS_RAIL], ["Ask", "Choose", "Pay", "Answer"]));

test("examples cover more than prediction markets and never name Polymarket", () => {
  assert.ok(HIRE_EXAMPLES.length >= 3);
  assert.ok(HIRE_EXAMPLES.every((e) => !/polymarket/i.test(e)));
});

test("the top-up names the exact shortfall, or nothing when it cannot be read", () => {
  assert.equal(shortfall("0.62", "0.42"), "0.20");
  assert.equal(shortfall("0.105", "0"), "0.105");
  assert.equal(shortfall("0.10", "0.50"), null, "a covered price has no shortfall");
  assert.equal(shortfall("0.10", null), null);
});
