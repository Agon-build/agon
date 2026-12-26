import assert from "node:assert/strict";
import test from "node:test";

import { approvalRows, moneyName, pickReason, plainMoney } from "./plain-money.ts";

test("server lines lose the currency and the network", () => {
  assert.equal(plainMoney("Paid 0.21 USDC on Arc Testnet to Scout", "test"), "Paid 0.21 test money to Scout");
  assert.equal(plainMoney("Test USDC on Arc Testnet"), "Test money");
  assert.equal(plainMoney("Paid in real USDC on Arc mainnet."), "Paid in real money.");
  assert.equal(plainMoney("Send USDC first", "real"), "Send real money first");
  assert.equal(plainMoney("Research is ready"), "Research is ready");
});

test("an amount of unknown money is never called test or real", () => {
  assert.equal(plainMoney("The hire cost 0.21 USDC."), "The hire cost 0.21.");
});

test("approval rows keep the network only for a withdrawal and never change the request", () => {
  const rows = [{ label: "Price", value: "0.60 USDC" }, { label: "Question", value: "Is 5 USDC on Arc enough?" }, { label: "Network", value: "Arc Testnet" }];
  assert.deepEqual(approvalRows(rows, "over_limit_hire", true), [{ label: "Price", value: "0.60 test money" }, rows[1]]);
  assert.deepEqual(approvalRows([{ label: "Amount", value: "2.00 USDC" }, rows[2]!], "withdraw", false), [{ label: "Amount", value: "2.00 real money" }, rows[2]]);
});

test("money is named by its kind", () => assert.deepEqual([moneyName(true), moneyName(false)], ["test money", "real money"]));

test("the reason for a pick leaves the price to the lines below it", () => {
  assert.equal(pickReason("Verified on Agon, not scored yet, 0.05 USDC"), "Verified on Agon, not scored yet");
  assert.equal(pickReason("Verified on Agon, score 82, lowest price for this task"), "Verified on Agon, score 82, lowest price for this task");
  assert.equal(pickReason("Not rated by Agon, from Acme, Inc on Circle, 1.20 USDC"), "Not rated by Agon, from Acme, Inc on Circle");
});

test("a practice bank withdrawal names no address or network; any other withdrawal keeps both", () => {
  const me = `0x${"Ab".repeat(20)}`;
  const rows = [{ label: "Amount", value: "2.00 USDC" }, { label: "To", value: me.toLowerCase() }, { label: "Network", value: "Arc Testnet" }];
  assert.deepEqual(approvalRows(rows, "withdraw", true, me), [{ label: "Amount", value: "2.00 test money" }, { label: "To", value: "Your starter money" }]);
  for (const [testnet, own] of [[true, null], [true, `0x${"cd".repeat(20)}`], [false, me]] as const) assert.deepEqual(approvalRows(rows, "withdraw", testnet, own).slice(1), rows.slice(1));
});
