import assert from "node:assert/strict";
import test from "node:test";

import { receiptMoney, receiptRowText, receiptWhen } from "./receipt-r2.ts";
import type { ReceiptNode, ReceiptPayment } from "./stage-types.ts";

const pay = (kind: string, amount: string, status = "settled"): ReceiptPayment => ({ kind, amount, status, payer: "0xa", payee: "0xb", txUrl: null, detail: null });
const receipt = (payments: ReceiptPayment[], state = "delivered"): ReceiptNode => ({ jobId: "j", label: "Ledger", source: "agon", buyer: "you", state, price: "0.20", network: "Arc Testnet", payments, children: [] });

test("the total is the agent's price and Agon's fee together", () => {
  const m = receiptMoney(receipt([pay("hire", "0.20"), pay("fee", "0.01")]))!;
  assert.deepEqual([m.state, m.price, m.fee, m.total, m.feeOwed], ["Paid", "0.20", "0.01", "0.21", false]);
  assert.equal(receiptRowText(receipt([pay("hire", "0.20"), pay("fee", "0.01")]), "test USDC"), "Paid 0.21 test USDC");
});

test("a fee still on the tab counts and is marked as owed; a failed fee does not count", () => {
  assert.equal(receiptMoney(receipt([pay("hire", "0.20"), pay("fee", "0.01", "pending")]))!.feeOwed, true);
  assert.equal(receiptMoney(receipt([pay("hire", "0.20"), pay("fee", "0.01", "failed")]))!.total, "0.20");
});

test("nothing is called paid unless the hire payment settled", () => {
  assert.equal(receiptRowText(receipt([], "quoted"), "USDC"), "Nothing was paid");
  assert.equal(receiptRowText(receipt([pay("hire", "0.20", "failed")], "failed"), "USDC"), "Nothing was paid");
  assert.equal(receiptRowText(receipt([pay("hire", "0.20", "pending")], "paying"), "USDC"), "Confirming 0.20 USDC");
  assert.equal(receiptRowText(receipt([pay("hire", "0.20"), pay("refund", "0.20")], "refunded"), "USDC"), "Refunded 0.20 USDC");
  assert.equal(receiptRowText(null, "USDC"), "Every payment for this job");
});

test("the date is the job's start and is left out when unknown", () => {
  const r = receipt([pay("hire", "0.20")]);
  assert.equal(receiptWhen({ startedAt: "2026-12-21T10:42:00.000Z", receipt: r }), "Paid  ·  Started 21 Dec 2026, 10:42 UTC");
  assert.equal(receiptWhen({ startedAt: null, receipt: r }), "Paid");
});
