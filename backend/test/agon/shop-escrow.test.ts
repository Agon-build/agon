import assert from "node:assert/strict";
import test from "node:test";

import { createEscrowDriver, ESCROW_STATUS, type CircleCallInput, type EscrowJobView, type EscrowReader } from "../../src/agon/shop/escrow.ts";

const ESCROW = "0x00000000000000000000000000000000000000e5" as const;
const USDC = "0x3600000000000000000000000000000000000000" as const;
const BUYER = "0x00000000000000000000000000000000000000b1" as const;
const TERMS = `0x${"aa".repeat(32)}` as const;
const REF = `0x${"01".repeat(32)}` as const;

function setup(states: Record<string, string> = {}, over: Partial<EscrowReader> = {}) {
  const calls: CircleCallInput[] = [];
  const driver = createEscrowDriver({
    escrow: ESCROW,
    usdc: USDC,
    reviewHours: 72,
    call: async (input) => { calls.push(input); return { id: `${input.abiFunctionSignature.split("(")[0]}-${calls.length}` }; },
    wait: async (id) => (states[id.split("-")[0]!] ?? "COMPLETE") as never,
    reader: {
      protocolFeeBps: async () => 500,
      jobByReference: async () => 42n,
      getJob: async (): Promise<EscrowJobView> => ({ status: ESCROW_STATUS.Created, amount: 4_900_000n, fee: 245_000n, acceptanceDeadline: new Date(0), reviewDeadline: null, deliverableHash: null }),
      ...over,
    },
  });
  return { driver, calls };
}

const create = { buyerWalletId: "w-buyer", buyerAddress: BUYER, orderId: "ord_1", clientReference: REF, listingId: 41n, termsHash: TERMS, amount: 4_900_000n };

test("hold: approve the amount and fee, then create the job, then read its id", async () => {
  const { driver, calls } = setup();
  assert.deepEqual(await driver.create(create), { escrowJobId: 42n });
  assert.equal(calls.length, 2);
  assert.deepEqual([calls[0]!.contractAddress, calls[0]!.abiFunctionSignature, calls[0]!.abiParameters], [USDC, "approve(address,uint256)", [ESCROW, "5145000"]]);
  assert.deepEqual([calls[1]!.contractAddress, calls[1]!.abiFunctionSignature, calls[1]!.abiParameters], [ESCROW, "createJob(bytes32,uint256,bytes32,uint256,uint64)", [REF, "41", TERMS, "4900000", "72"]]);
  assert.ok(calls.every((c) => c.walletId === "w-buyer"));
});

test("a failed approve never sends the job", async () => {
  const { driver, calls } = setup({ approve: "FAILED" });
  assert.deepEqual(await driver.create(create), { failed: "approve_failed" });
  assert.equal(calls.length, 1);
});

test("a failed createJob leaves the order not paid", async () => {
  const { driver } = setup({ createJob: "FAILED" });
  assert.deepEqual(await driver.create(create), { failed: "create_failed" });
});

test("a job that does not show up after a complete create is reported, not guessed", async () => {
  const { driver } = setup({}, { jobByReference: async () => 0n });
  assert.deepEqual(await driver.create(create), { failed: "job_not_found" });
});

test("a retried hold uses the same Circle keys", async () => {
  const a = setup();
  await a.driver.create(create);
  const b = setup();
  await b.driver.create(create);
  assert.deepEqual(a.calls.map((c) => c.idempotencyKey), b.calls.map((c) => c.idempotencyKey));
  assert.notEqual(a.calls[0]!.idempotencyKey, a.calls[1]!.idempotencyKey);
});

test("a hold whose job already exists does not pay twice", async () => {
  const { driver, calls } = setup({}, { jobByReference: async () => 42n });
  assert.deepEqual(await driver.existing(BUYER, REF), 42n);
  assert.equal(calls.length, 0);
});

test("each step calls the right function from the right wallet", async () => {
  const { driver, calls } = setup();
  const reason = `0x${"cc".repeat(32)}` as const;
  const deliverable = `0x${"dd".repeat(32)}` as const;
  assert.equal(await driver.act("accept", 42n, { walletId: "w-service" }), "done");
  assert.equal(await driver.act("submit", 42n, { walletId: "w-service", hash: deliverable }), "done");
  assert.equal(await driver.act("accept_submission", 42n, { walletId: "w-buyer" }), "done");
  assert.equal(await driver.act("reject", 42n, { walletId: "w-buyer", hash: reason }), "done");
  assert.equal(await driver.act("claim_refund", 42n, { walletId: "w-buyer" }), "done");
  assert.equal(await driver.act("fail", 42n, { walletId: "w-buyer" }), "done");
  assert.equal(await driver.act("auto_accept", 42n, { walletId: "w-agon" }), "done");
  assert.equal(await driver.act("resolve_refund", 42n, { walletId: "w-resolver" }), "done");
  assert.deepEqual(calls.map((c) => [c.walletId, c.abiFunctionSignature, c.abiParameters]), [
    ["w-service", "acceptJob(uint256)", ["42"]],
    ["w-service", "submitJob(uint256,bytes32)", ["42", deliverable]],
    ["w-buyer", "acceptSubmission(uint256)", ["42"]],
    ["w-buyer", "rejectSubmission(uint256,bytes32)", ["42", reason]],
    ["w-buyer", "claimRefundAfterRejection(uint256)", ["42"]],
    ["w-buyer", "failJob(uint256)", ["42"]],
    ["w-agon", "autoAccept(uint256)", ["42"]],
    ["w-resolver", "resolveDispute(uint256,bool)", ["42", false]],
  ]);
});

test("a step that fails on chain says so", async () => {
  const { driver } = setup({ acceptSubmission: "FAILED" });
  assert.deepEqual(await driver.act("accept_submission", 42n, { walletId: "w-buyer" }), { failed: "accept_submission_failed" });
  await assert.rejects(driver.act("submit", 42n, { walletId: "w" }), /hash/);
});
