import assert from "node:assert/strict";
import test from "node:test";

import { feeLine, HIRE_STEPS_RAIL, moneyLine, shortfall } from "./hire-layout.ts";

test("money is named from the record's own network", () => {
  assert.equal(moneyLine("Arc Testnet"), "Test money");
  assert.equal(moneyLine("Arc mainnet"), "Real money");
  assert.equal(moneyLine("arc-testnet"), "Test money");
  assert.equal(moneyLine("arc"), "Real money");
  assert.equal(moneyLine("Arc"), "Real money");
});

test("an unknown network is never guessed as test money", () => {
  assert.equal(moneyLine("Base"), null);
  assert.equal(moneyLine(""), null);
});

test("a direct hire shows no routing fee", () => {
  assert.equal(feeLine(true, "0.015", (v) => `$${v}`), "None, you picked it");
  assert.equal(feeLine(false, "0.015", (v) => `$${v}`), "$0.015 (5%)");
  assert.equal(feeLine(false, "0", (v) => `$${v}`), "None");
});

test("the rail has four steps", () => assert.deepEqual([...HIRE_STEPS_RAIL], ["Ask", "Choose", "Pay", "Answer"]));

test("the top-up names the exact shortfall, or nothing when it cannot be read", () => {
  assert.equal(shortfall("0.62", "0.42"), "0.20");
  assert.equal(shortfall("0.105", "0"), "0.105");
  assert.equal(shortfall("0.10", "0.50"), null, "a covered price has no shortfall");
  assert.equal(shortfall("0.10", null), null);
});
