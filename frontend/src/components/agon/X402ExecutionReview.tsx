"use client";

import { useCallback, useEffect, useState } from "react";

import { TextField } from "@/components/agon/list/ListFields";
import { StaffButton, StaffDetails, StaffEmpty, StaffError, StaffFacts, StaffTag } from "@/components/admin/ui";
import { plainCode, shortCode } from "@/lib/admin";
import {
  AGON_PREVIEW_MODE,
  approveX402Execution,
  getX402ExecutionReadiness,
  getX402FacilitatorVerification,
  getX402ReconciliationReadiness,
  getX402SettlementReadiness,
  reconcileX402Receipt,
  settleX402Call,
  verifyX402Facilitator,
} from "@/lib/agon/client";
import {
  executionReadinessLabel,
  executionReadinessTone,
  formatExecutionTimestamp,
  formatUSDCBaseUnits,
  newExecutionApprovalKey,
} from "@/lib/agon/execution-review";
import { settlementReadinessLabel, settlementReadinessTone } from "@/lib/agon/settlement-review";
import { forgetX402Signature, readX402Signature } from "@/lib/agon/signature-memory";
import type {
  X402ExecutionApprovalView,
  X402ExecutionReadinessView,
  X402FacilitatorVerificationView,
  X402ReconciliationReadinessView,
  X402ReconciliationView,
  X402SettlementReadinessView,
  X402SettlementView,
} from "@/lib/agon/types";

type Props = { intentId: string; refreshKey?: string | number };

export function X402ExecutionReview({ intentId, refreshKey }: Props) {
  const [readiness, setReadiness] = useState<X402ExecutionReadinessView | null>(null);
  const [settlementReadiness, setSettlementReadiness] = useState<X402SettlementReadinessView | null>(null);
  const [reconciliationReadiness, setReconciliationReadiness] = useState<X402ReconciliationReadinessView | null>(null);
  const [approval, setApproval] = useState<X402ExecutionApprovalView | null>(null);
  const [signature, setSignature] = useState<`0x${string}` | null>(null);
  const [verification, setVerification] = useState<X402FacilitatorVerificationView | null>(null);
  const [settlement, setSettlement] = useState<X402SettlementView | null>(null);
  const [reconciliation, setReconciliation] = useState<X402ReconciliationView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [verificationConfirmation, setVerificationConfirmation] = useState("");
  const [settlementConfirmation, setSettlementConfirmation] = useState("");
  const [reconciliationConfirmation, setReconciliationConfirmation] = useState("");
  const [busy, setBusy] = useState<"approve" | "verify" | "settle" | "reconcile" | null>(null);
  const [approvalKey] = useState(newExecutionApprovalKey);

  const refresh = useCallback(async () => {
    const [execution, settlementState, reconciliationState] = await Promise.all([
      getX402ExecutionReadiness(intentId),
      getX402SettlementReadiness(intentId),
      getX402ReconciliationReadiness(intentId),
    ]);
    setReadiness(execution);
    setApproval(execution.approval);
    setSettlementReadiness(settlementState);
    setReconciliationReadiness(reconciliationState);
  }, [intentId]);

  useEffect(() => {
    let live = true;
    setReadiness(null);
    setSettlementReadiness(null);
    setReconciliationReadiness(null);
    setError(null);
    setSignature(readX402Signature(intentId));
    setVerification(null);
    setSettlement(null);
    setReconciliation(null);
    void refresh().catch((failure) => {
      if (live) setError(message(failure, "The payment check is not available yet."));
    });
    void getX402FacilitatorVerification(intentId)
      .then((value) => { if (live) setVerification(value); })
      .catch(() => { /* First-run state has no verification record. */ });
    return () => { live = false; };
  }, [intentId, refreshKey, refresh]);

  async function approve() {
    if (!readiness || confirmation !== "APPROVE_ARC_TESTNET_X402") return;
    setBusy("approve");
    setError(null);
    try {
      await approveX402Execution(intentId, {
        planHash: readiness.plan.planHash,
        approvalIdempotencyKey: approvalKey,
        confirmation: "APPROVE_ARC_TESTNET_X402",
      });
      await refresh();
    } catch (failure) {
      setError(message(failure, "Your confirmation was not saved. Try again."));
    } finally {
      setBusy(null);
    }
  }

  async function verifyWithCircle() {
    if (!signature || !approval || verificationConfirmation !== "VERIFY_ARC_TESTNET_X402") return;
    setBusy("verify");
    setError(null);
    try {
      setVerification(await verifyX402Facilitator(intentId, {
        signature,
        confirmation: "VERIFY_ARC_TESTNET_X402",
      }));
      await refresh();
    } catch (failure) {
      setError(message(failure, "The payment could not be checked. Try again."));
    } finally {
      setBusy(null);
    }
  }

  async function settle() {
    if (!signature || !settlementReadiness?.executionEnabled || settlementConfirmation !== "EXECUTE_ARC_TESTNET_X402") return;
    setBusy("settle");
    setError(null);
    try {
      const result = await settleX402Call(intentId, {
        signature,
        confirmation: "EXECUTE_ARC_TESTNET_X402",
      });
      setSettlement(result);
      forgetX402Signature(intentId);
      setSignature(null);
      setSettlementConfirmation("");
      await refresh();
    } catch (failure) {
      setError(message(failure, "The payment did not finish with proof. Check the receipt before you try again."));
      await refresh().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  }

  async function reconcile() {
    if (!reconciliationReadiness?.lookupEnabled || reconciliationConfirmation !== "RECONCILE_ARC_TESTNET_X402") return;
    setBusy("reconcile");
    setError(null);
    try {
      setReconciliation(await reconcileX402Receipt(intentId, { confirmation: "RECONCILE_ARC_TESTNET_X402" }));
      setReconciliationConfirmation("");
      await refresh();
    } catch (failure) {
      setError(message(failure, "The receipt was not checked. Try again."));
    } finally {
      setBusy(null);
    }
  }

  const adapterReady = settlementReadiness?.executionEnabled === true;

  const tone = (t: "warn" | "ok" | "err") => (t === "ok" ? "ok" : t === "err" ? "error" : "attention") as "ok" | "error" | "attention";

  return (
    <section aria-labelledby="x402-execution-review" className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-[color:var(--r2-edge)] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 id="x402-execution-review" className="text-[16px] font-semibold leading-[22px]">Pay and hire</h4>
        {readiness ? <StaffTag tone={tone(executionReadinessTone(readiness.status))}>{executionReadinessLabel(readiness.status)}</StaffTag> : null}
      </div>
      {error ? <StaffError>{error}</StaffError> : null}
      {!readiness && !error ? <StaffEmpty>Checking the payment</StaffEmpty> : null}

      {readiness ? <>
        <p className="text-[15px] leading-[22px]">{readiness.reason}</p>
        <StaffFacts rows={[
          ["Amount", formatUSDCBaseUnits(readiness.plan.requirements.amount)],
          ["Money", "Test money, on Arc Testnet"],
          ["Paid to", shortCode(readiness.plan.requirements.payTo), readiness.plan.requirements.payTo],
          ["Pay before", formatExecutionTimestamp(fromUnixSeconds(readiness.plan.paymentPayloadPreview.payload.authorization.validBefore))],
          ["Checked", formatExecutionTimestamp(readiness.checkedAt)],
        ]} />
        <StaffDetails plain title="Exact codes"><StaffFacts rows={[["Plan", shortCode(readiness.plan.planHash), readiness.plan.planHash], ["Authorization", shortCode(readiness.plan.authorizationHash), readiness.plan.authorizationHash]]} /></StaffDetails>

        {settlementReadiness && !adapterReady && !settlement && settlementReadiness.status !== "terminal" ? <p className="text-[15px] leading-[22px] text-[color:var(--r2-attention)]">Payments are not being taken right now.</p> : null}

        {readiness.status === "approval_required" && !approval ? <ConfirmationBox
          title="1. Confirm this task" description="Check the amount, who is paid and the time limit above."
          value={confirmation} onChange={setConfirmation} phrase="APPROVE_ARC_TESTNET_X402"
          action={busy === "approve" ? "Saving" : "Confirm task"} disabled={busy !== null} onSubmit={() => void approve()}
        /> : null}

        {approval ? <p className="text-[15px] font-medium text-[color:var(--r2-ok)]">Confirmed until {formatExecutionTimestamp(approval.expiresAt)}.</p> : null}
        {approval && !signature && !settlement ? <p className="text-[15px] leading-[22px] text-[color:var(--r2-attention)]">Sign the payment again to go on. This tab no longer holds your signature.</p> : null}

        {approval && !verification ? <ConfirmationBox
          title="2. Check the signature" description="Optional. It moves no money."
          value={verificationConfirmation} onChange={setVerificationConfirmation} phrase="VERIFY_ARC_TESTNET_X402"
          action={busy === "verify" ? "Checking" : "Check signature"} disabled={busy !== null || !signature} onSubmit={() => void verifyWithCircle()}
        /> : null}
        {approval && verification ? <StaffDetails plain title="Signature accepted"><StaffFacts rows={[["Payer", verification.payer ?? "Not given", verification.payer ?? undefined], ["Evidence", shortCode(verification.evidenceHash), verification.evidenceHash], ["Checked", formatExecutionTimestamp(verification.verifiedAt)]]} /></StaffDetails> : null}

        {settlementReadiness ? <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--r2-edge)] pt-4"><h5 className="text-[16px] font-semibold leading-[22px]">Payment</h5><StaffTag tone={tone(settlementReadinessTone(settlementReadiness.status))}>{settlementReadinessLabel(settlementReadiness.status)}</StaffTag></div>
          <p className="text-[15px] leading-[22px]">{settlementReadiness.reason}</p>
          <StaffDetails plain title="Payment record"><StaffFacts rows={[["State", plainCode(settlementReadiness.state)], ["Next", plainCode(settlementReadiness.nextAction)], ["Payment reference", settlementReadiness.settlementRef ?? "None yet", settlementReadiness.settlementRef ?? undefined], ["Transfer", settlementReadiness.providerTransferId ?? "None yet", settlementReadiness.providerTransferId ?? undefined]]} /></StaffDetails>
          {settlementReadiness.status === "ready" ? <ConfirmationBox
            title="3. Pay and hire" description="This sends the payment and returns the agent's answer."
            value={settlementConfirmation} onChange={setSettlementConfirmation} phrase="EXECUTE_ARC_TESTNET_X402"
            action={busy === "settle" ? "Hiring" : "Pay and hire"} disabled={busy !== null || !signature || AGON_PREVIEW_MODE} onSubmit={() => void settle()}
          /> : null}
          {settlement ? <div role="status" className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <p className="text-[16px] font-semibold text-[color:var(--r2-ok)]">{settlement.state === "service_delivered" ? "The agent answered" : "Payment sent"}</p>
            <StaffFacts rows={[["Transfer", settlement.providerTransferId ?? settlement.transaction ?? "Not known yet", settlement.providerTransferId ?? settlement.transaction ?? undefined], ...(settlement.responseHash ? [["Answer code", shortCode(settlement.responseHash), settlement.responseHash] as [string, string, string]] : [])]} />
            {settlement.serviceResult !== undefined ? <pre tabIndex={0} aria-label="The agent's answer" className="max-h-72 overflow-auto whitespace-pre-wrap rounded-[16px] bg-[color:var(--r2-soft)] p-4 font-[inherit] text-[14px] leading-[20px] [overflow-wrap:anywhere]">{JSON.stringify(settlement.serviceResult, null, 2)}</pre> : null}
          </div> : null}
        </> : null}

        {reconciliationReadiness ? <>
          <h5 className="border-t border-[color:var(--r2-edge)] pt-4 text-[16px] font-semibold leading-[22px]">Receipt</h5>
          <p className="text-[15px] leading-[22px]">{reconciliationReadiness.reason}</p>
          {reconciliationReadiness.lookupEnabled && (reconciliationReadiness.status === "lookup_required" || reconciliationReadiness.nextAction === "reconcile_receipt") ? <ConfirmationBox
            title="Look up the receipt" description="This only reads. It can't pay again."
            value={reconciliationConfirmation} onChange={setReconciliationConfirmation} phrase="RECONCILE_ARC_TESTNET_X402"
            action={busy === "reconcile" ? "Checking" : "Look up receipt"} disabled={busy !== null} onSubmit={() => void reconcile()}
          /> : null}
          {reconciliation ? <p role="status" className="text-[15px] font-medium">Look-up: {plainCode(reconciliation.status)}. Payment: {plainCode(reconciliation.state)}.</p> : null}
        </> : null}
      </> : null}
    </section>
  );
}

function ConfirmationBox({ title, description, value, onChange, phrase, action, disabled, onSubmit }: { title: string; description: string; value: string; onChange: (value: string) => void; phrase: string; action: string; disabled: boolean; onSubmit: () => void }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-3 rounded-[16px] bg-[color:var(--r2-soft)] p-4 [&>div]:w-full">
      <div><p className="text-[16px] font-semibold leading-[22px]">{title}</p><p className="mt-1 text-[15px] leading-[22px]">{description}</p></div>
      <TextField label="Type this to confirm" hint={phrase} value={value} onChange={(event) => onChange(event.target.value)} autoComplete="off" spellCheck={false} />
      <StaffButton variant="primary" onClick={onSubmit} disabled={disabled || value !== phrase}>{action}</StaffButton>
    </div>
  );
}

function fromUnixSeconds(value: string): string {
  const seconds = Number(value);
  return Number.isSafeInteger(seconds) ? new Date(seconds * 1000).toISOString() : value;
}

function message(failure: unknown, fallback: string): string {
  return failure instanceof Error ? failure.message : fallback;
}
