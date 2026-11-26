/// Holds and releases shop money through AgonJobEscrowV2 on Arc Testnet.
///
/// Every write goes through a Circle developer-controlled wallet: the buyer's
/// (approve, createJob, acceptSubmission, rejectSubmission, claimRefund, failJob),
/// the service's (acceptJob, submitJob), Agon's (autoAccept, which anyone may
/// call) or the dispute resolver's. Circle states checked 2026-11-26 at
/// https://developers.circle.com/w3s/asynchronous-states-and-statuses: terminal
/// states are COMPLETE, CANCELLED, FAILED and DENIED.
///
/// Contract rules this relies on (contracts/src/AgonJobEscrowV2.sol): createJob
/// pulls amount plus fee; one window of reviewHours from creation covers accepting
/// and submitting; the review window of reviewHours starts at submit; a rejection
/// can be disputed for 7 days and only then refunded by the buyer; failJob refunds
/// after the acceptance window; jobByReference(buyer, clientReference) gives the id.

import { stableUuid } from "../playground/seasons/committer.ts";

export const ESCROW_STATUS = { Created: 0, Accepted: 1, Submitted: 2, Complete: 3, Rejected: 4, Disputed: 5, Failed: 6 } as const;

export type CircleCallInput = {
  walletId: string;
  contractAddress: `0x${string}`;
  abiFunctionSignature: string;
  abiParameters: (string | boolean)[];
  idempotencyKey: string;
  refId: string;
};
export type TxEnd = "COMPLETE" | "FAILED" | "CANCELLED" | "DENIED" | "TIMEOUT";

export type EscrowJobView = {
  status: number;
  amount: bigint;
  fee: bigint;
  acceptanceDeadline: Date;
  reviewDeadline: Date | null;
  deliverableHash: `0x${string}` | null;
};

export type EscrowReader = {
  protocolFeeBps(): Promise<number>;
  jobByReference(buyer: `0x${string}`, clientReference: `0x${string}`): Promise<bigint>;
  getJob(jobId: bigint): Promise<EscrowJobView>;
};

export type EscrowAction = "accept" | "submit" | "accept_submission" | "auto_accept" | "reject" | "dispute" | "claim_refund" | "fail" | "resolve_pay" | "resolve_refund";

const SIGNATURES: Record<EscrowAction, string> = {
  accept: "acceptJob(uint256)",
  submit: "submitJob(uint256,bytes32)",
  accept_submission: "acceptSubmission(uint256)",
  auto_accept: "autoAccept(uint256)",
  reject: "rejectSubmission(uint256,bytes32)",
  dispute: "openDispute(uint256,bytes32)",
  claim_refund: "claimRefundAfterRejection(uint256)",
  fail: "failJob(uint256)",
  resolve_pay: "resolveDispute(uint256,bool)",
  resolve_refund: "resolveDispute(uint256,bool)",
};
const NEEDS_HASH: ReadonlySet<EscrowAction> = new Set(["submit", "reject", "dispute"]);
const HASH = /^0x[0-9a-fA-F]{64}$/;

export type CreateHold = {
  buyerWalletId: string;
  buyerAddress: `0x${string}`;
  orderId: string;
  clientReference: `0x${string}`;
  listingId: bigint;
  termsHash: `0x${string}`;
  amount: bigint;
};

export type EscrowDriver = {
  existing(buyer: `0x${string}`, clientReference: `0x${string}`): Promise<bigint | null>;
  create(o: CreateHold): Promise<{ escrowJobId: bigint } | { failed: string }>;
  act(action: EscrowAction, jobId: bigint, opts: { walletId: string; hash?: `0x${string}`; attempt?: number }): Promise<"done" | { failed: string }>;
  read(jobId: bigint): Promise<EscrowJobView>;
};

export function createEscrowDriver(deps: {
  escrow: `0x${string}`;
  usdc: `0x${string}`;
  reviewHours: number;
  call: (input: CircleCallInput) => Promise<{ id: string }>;
  wait: (circleTxId: string) => Promise<TxEnd>;
  reader: EscrowReader;
}): EscrowDriver {
  async function run(input: Omit<CircleCallInput, "idempotencyKey" | "refId">, key: string): Promise<TxEnd> {
    const tx = await deps.call({ ...input, idempotencyKey: stableUuid(key), refId: key.slice(0, 64) });
    return deps.wait(tx.id);
  }

  return {
    async existing(buyer, ref) {
      const id = await deps.reader.jobByReference(buyer, ref);
      return id > 0n ? id : null;
    },

    async create(o) {
      const feeBps = await deps.reader.protocolFeeBps();
      const total = o.amount + (o.amount * BigInt(feeBps)) / 10_000n;
      const approved = await run(
        { walletId: o.buyerWalletId, contractAddress: deps.usdc, abiFunctionSignature: "approve(address,uint256)", abiParameters: [deps.escrow, total.toString()] },
        `agon-shop:${o.orderId}:approve`,
      );
      if (approved !== "COMPLETE") return { failed: "approve_failed" };
      const created = await run(
        {
          walletId: o.buyerWalletId,
          contractAddress: deps.escrow,
          abiFunctionSignature: "createJob(bytes32,uint256,bytes32,uint256,uint64)",
          abiParameters: [o.clientReference, o.listingId.toString(), o.termsHash, o.amount.toString(), String(deps.reviewHours)],
        },
        `agon-shop:${o.orderId}:create`,
      );
      if (created !== "COMPLETE") return { failed: "create_failed" };
      const id = await deps.reader.jobByReference(o.buyerAddress, o.clientReference);
      return id > 0n ? { escrowJobId: id } : { failed: "job_not_found" };
    },

    async act(action, jobId, opts) {
      const params: (string | boolean)[] = [jobId.toString()];
      if (NEEDS_HASH.has(action)) {
        if (!opts.hash || !HASH.test(opts.hash)) throw new Error(`${action} needs a 32-byte hash`);
        params.push(opts.hash);
      }
      if (action === "resolve_pay") params.push(true);
      if (action === "resolve_refund") params.push(false);
      const end = await run(
        { walletId: opts.walletId, contractAddress: deps.escrow, abiFunctionSignature: SIGNATURES[action], abiParameters: params },
        `agon-shop:job:${jobId}:${action}:${opts.attempt ?? 0}`,
      );
      return end === "COMPLETE" ? "done" : { failed: `${action}_failed` };
    },

    read: (jobId) => deps.reader.getJob(jobId),
  };
}
