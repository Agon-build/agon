import assert from "node:assert/strict";
import test from "node:test";

import { next, isFinal, type OrderEvent, type OrderState } from "../../src/agon/shop/orders.ts";

const HASH = `0x${"ab".repeat(32)}` as const;
const DEADLINE = new Date("2026-11-29T09:00:00Z");
const esc = (state: OrderState, revisions = 0, checkFailures = 0) => ({ state, pay: "escrow" as const, revisions, checkFailures });
const per = (state: OrderState) => ({ state, pay: "per-call" as const, revisions: 0, checkFailures: 0 });
const stateOf = (r: ReturnType<typeof next>) => ("refused" in r ? `refused:${r.refused}` : r.state);

test("escrow order: the happy path from sample to accepted", () => {
  const steps: [OrderState, OrderEvent, string][] = [
    ["sample_paying", { type: "sample_paid" }, "sample_ready"],
    ["sample_ready", { type: "hold_sent" }, "holding"],
    ["holding", { type: "hold_confirmed", escrowJobId: 7n }, "held"],
    ["held", { type: "service_started" }, "working"],
    ["working", { type: "submitted", deliverableHash: HASH }, "checking"],
    ["checking", { type: "check_passed", reviewDeadline: DEADLINE }, "delivered"],
    ["delivered", { type: "buyer_accepted" }, "accepted"],
  ];
  for (const [from, e, to] of steps) assert.equal(stateOf(next(esc(from), e)), to, `${from} + ${e.type}`);
});

test("escrow order: failures and refunds", () => {
  assert.equal(stateOf(next(esc("sample_paying"), { type: "sample_failed" })), "refunded");
  assert.equal(stateOf(next(esc("holding"), { type: "hold_failed" })), "not_paid");
  assert.equal(stateOf(next(esc("delivered"), { type: "buyer_rejected" })), "rejected");
  assert.equal(stateOf(next(esc("rejected"), { type: "refund_confirmed" })), "refunded");
  assert.equal(stateOf(next(esc("held"), { type: "window_missed" })), "failed");
  assert.equal(stateOf(next(esc("working"), { type: "window_missed" })), "failed");
  assert.equal(stateOf(next(esc("failed"), { type: "refund_confirmed" })), "refunded");
  assert.equal(stateOf(next(esc("delivered"), { type: "auto_accepted" })), "accepted");
  assert.equal(stateOf(next(esc("rejected"), { type: "dispute_opened" })), "disputed");
  assert.match(stateOf(next(esc("delivered"), { type: "dispute_opened" })), /^refused:/);
  assert.equal(stateOf(next(esc("change_asked", 1), { type: "window_missed" })), "rejected");
});

test("one revision, then a change is a new order", () => {
  const asked = next(esc("delivered"), { type: "buyer_asked_change" });
  assert.equal(stateOf(asked), "change_asked");
  assert.equal("refused" in asked ? null : asked.revisions, 1);
  assert.equal(stateOf(next(esc("change_asked", 1), { type: "submitted", deliverableHash: HASH })), "checking");
  assert.equal(stateOf(next(esc("delivered", 1), { type: "buyer_asked_change" })), "refused:second_change_is_new_order");
  assert.equal(stateOf(next(esc("delivered", 1), { type: "buyer_rejected" })), "rejected");
});

test("a failed check sends the work back once, then the order fails (nothing was handed in on chain)", () => {
  const first = next(esc("checking"), { type: "check_failed" });
  assert.equal(stateOf(first), "working");
  assert.equal("refused" in first ? null : first.checkFailures, 1);
  assert.equal(stateOf(next(esc("checking", 0, 1), { type: "check_failed" })), "failed");
});

test("auto acceptance only from delivered", () => {
  for (const s of ["held", "working", "checking", "change_asked", "sample_ready"] as OrderState[]) {
    assert.match(stateOf(next(esc(s), { type: "auto_accepted" })), /^refused:/, s);
  }
});

test("nothing leaves a final state", () => {
  for (const s of ["accepted", "refunded", "not_paid"] as OrderState[]) {
    assert.ok(isFinal(s), s);
    for (const e of [{ type: "buyer_rejected" }, { type: "refund_confirmed" }, { type: "auto_accepted" }, { type: "hold_sent" }] as OrderEvent[]) {
      assert.match(stateOf(next(esc(s), e)), /^refused:/, `${s} + ${e.type}`);
    }
  }
  assert.ok(!isFinal("failed")); // a failed escrow job still waits for its refund
  assert.ok(!isFinal("rejected"));
});

test("per call order: paid, delivered, accepted, or refunded", () => {
  assert.equal(stateOf(next(per("sample_paying"), { type: "sample_paid" })), "delivered");
  assert.equal(stateOf(next(per("delivered"), { type: "buyer_accepted" })), "accepted");
  assert.equal(stateOf(next(per("sample_paying"), { type: "sample_failed" })), "refunded");
  assert.match(stateOf(next(per("delivered"), { type: "buyer_asked_change" })), /^refused:/);
  assert.match(stateOf(next(per("delivered"), { type: "hold_sent" })), /^refused:/);
});

test("escrow steps are refused on a per call order and the other way round", () => {
  assert.match(stateOf(next(per("sample_paying"), { type: "hold_confirmed", escrowJobId: 1n })), /^refused:/);
  assert.match(stateOf(next(esc("held"), { type: "buyer_accepted" })), /^refused:/);
});
