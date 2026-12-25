"use client";

import { useMemo, useState, type ReactNode } from "react";

import { TextField } from "@/components/agon/list/ListFields";
import { StaffButton, StaffCard, StaffDone, StaffError, StaffFacts } from "@/components/admin/ui";
import { useArcWrite } from "@/hooks/useArcWrite";
import { useAuth } from "@/hooks/useAuth";
import {
  getAgonPrizeClaimTransaction,
  getAgonSyndicateContributionTransaction,
  markAgonPrizeClaimSubmitted,
  markAgonSyndicateContributionSubmitted,
  prepareAgonPrizeClaim,
  prepareAgonSyndicateContribution,
  reconcileAgonPrizeClaim,
  reconcileAgonSyndicateContribution,
} from "@/lib/agon/client";
import { agonPrizeVaultAbi, agonSyndicateRegistryAbi } from "@/lib/agon/abi";
import type {
  AgonPrizeClaimView,
  AgonSyndicateContributionView,
  AgonSyndicatePrizeTransactionView,
} from "@/lib/agon/types";
import { plainCode, shortCode } from "@/lib/admin";
import { confirmTx } from "@/lib/arc";

const hashPattern = /^0x[0-9a-fA-F]{64}$/;
const addressPattern = /^0x[0-9a-fA-F]{40}$/;
const positiveInteger = /^[1-9]\d*$/;
const nonNegativeInteger = /^\d+$/;

export function AgonSyndicatePrizeIntentPanel() {
  const { me } = useAuth();
  const { writeContractAsync, isPending } = useArcWrite();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [syndicateId, setSyndicateId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [contributionKey, setContributionKey] = useState("");
  const [score, setScore] = useState("");
  const [evidenceHash, setEvidenceHash] = useState("");
  const [contribution, setContribution] = useState<AgonSyndicateContributionView | null>(null);
  const [contributionTx, setContributionTx] = useState<AgonSyndicatePrizeTransactionView | null>(null);

  const [poolKey, setPoolKey] = useState("");
  const [claimIndex, setClaimIndex] = useState("0");
  const [beneficiary, setBeneficiary] = useState("");
  const [claimAmount, setClaimAmount] = useState("");
  const [claimProof, setClaimProof] = useState("");
  const [claim, setClaim] = useState<AgonPrizeClaimView | null>(null);
  const [claimTx, setClaimTx] = useState<AgonSyndicatePrizeTransactionView | null>(null);

  const resolvedBeneficiary = beneficiary || me?.address || "";
  const contributionValid = positiveInteger.test(syndicateId)
    && positiveInteger.test(agentId)
    && hashPattern.test(contributionKey)
    && positiveInteger.test(score)
    && hashPattern.test(evidenceHash);
  const claimProofValues = useMemo(
    () => claimProof.split(/[\s,]+/).map((value) => value.trim()).filter(Boolean),
    [claimProof],
  );
  const claimValid = hashPattern.test(poolKey)
    && nonNegativeInteger.test(claimIndex)
    && addressPattern.test(resolvedBeneficiary)
    && positiveInteger.test(claimAmount)
    && claimProofValues.every((value) => hashPattern.test(value));

  function resetStatus() {
    setMessage(null);
    setError(null);
  }

  async function prepareContribution() {
    if (!me) { setError("Sign in first."); return; }
    if (!contributionValid) return;
    setBusy(true); resetStatus(); setContribution(null); setContributionTx(null);
    try {
      const next = await prepareAgonSyndicateContribution({
        idempotencyKey: `admin-syndicate-contribution-${syndicateId}-${contributionKey}`,
        syndicateId,
        agentId,
        contributionKey: contributionKey as `0x${string}`,
        score,
        evidenceHash: evidenceHash as `0x${string}`,
      });
      setContribution(next);
      setContributionTx(await getAgonSyndicateContributionTransaction(next.intentId));
      setMessage("Ready to sign. Check the details first.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The contribution was not prepared. Try again."); }
    finally { setBusy(false); }
  }

  async function prepareClaim() {
    if (!me) { setError("Sign in first."); return; }
    if (!claimValid) return;
    setBusy(true); resetStatus(); setClaim(null); setClaimTx(null);
    try {
      const next = await prepareAgonPrizeClaim({
        idempotencyKey: `admin-prize-claim-${poolKey}-${claimIndex}-${resolvedBeneficiary}`,
        poolKey: poolKey as `0x${string}`,
        index: claimIndex,
        beneficiary: resolvedBeneficiary as `0x${string}`,
        amount: claimAmount,
        proof: claimProofValues as `0x${string}`[],
      });
      setClaim(next);
      setClaimTx(await getAgonPrizeClaimTransaction(next.intentId));
      setMessage("Ready to sign. Check the details first.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The claim was not prepared. Try again."); }
    finally { setBusy(false); }
  }

  async function submitContribution() {
    if (!contribution || !contributionTx) return;
    setBusy(true); resetStatus();
    try {
      const hash = await writeContractAsync({
        address: contributionTx.to,
        abi: agonSyndicateRegistryAbi,
        functionName: contributionTx.functionName,
        args: contributionTx.args,
      });
      await confirmTx(hash);
      const submitted = await markAgonSyndicateContributionSubmitted(contribution.intentId, hash);
      setContribution(submitted);
      setContribution(await reconcileAgonSyndicateContribution(contribution.intentId));
      setMessage(`Contribution confirmed. Record: ${hash}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The contribution was not confirmed, so nothing was recorded."); }
    finally { setBusy(false); }
  }

  async function submitClaim() {
    if (!claim || !claimTx) return;
    setBusy(true); resetStatus();
    try {
      const hash = await writeContractAsync({
        address: claimTx.to,
        abi: agonPrizeVaultAbi,
        functionName: claimTx.functionName,
        args: claimTx.args,
      });
      await confirmTx(hash);
      const submitted = await markAgonPrizeClaimSubmitted(claim.intentId, hash);
      setClaim(submitted);
      setClaim(await reconcileAgonPrizeClaim(claim.intentId));
      setMessage(`Claim confirmed. Record: ${hash}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The claim was not confirmed, so nothing was recorded."); }
    finally { setBusy(false); }
  }

  async function reconcileContribution() {
    if (!contribution) return;
    setBusy(true); resetStatus();
    try { setContribution(await reconcileAgonSyndicateContribution(contribution.intentId)); setMessage("Contribution confirmed."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The contribution could not be checked. Try again."); }
    finally { setBusy(false); }
  }

  async function reconcileClaim() {
    if (!claim) return;
    setBusy(true); resetStatus();
    try { setClaim(await reconcileAgonPrizeClaim(claim.intentId)); setMessage("Claim confirmed."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The claim could not be checked. Try again."); }
    finally { setBusy(false); }
  }

  const waiting = busy || isPending;
  return (
    <StaffCard title="Team scores and prizes" note="Prepare, check the details, then sign with your wallet." level={3}>
      {message ? <StaffDone>{message}</StaffDone> : null}
      {error ? <StaffError>{error}</StaffError> : null}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-2">
        <Step title="Record a team score">
          <TextField label="Team number" inputMode="numeric" value={syndicateId} onChange={(e) => setSyndicateId(e.target.value)} />
          <TextField label="Agent number" inputMode="numeric" value={agentId} onChange={(e) => setAgentId(e.target.value)} />
          <TextField label="Contribution code" value={contributionKey} onChange={(e) => setContributionKey(e.target.value)} hint="0x and 64 characters." />
          <TextField label="Score" inputMode="numeric" value={score} onChange={(e) => setScore(e.target.value)} />
          <TextField label="Evidence code" value={evidenceHash} onChange={(e) => setEvidenceHash(e.target.value)} hint="0x and 64 characters." />
          <div className="flex flex-wrap gap-2">
            <StaffButton disabled={waiting || !contributionValid} onClick={() => void prepareContribution()}>{busy ? "Working" : "Prepare"}</StaffButton>
            {contribution && contributionTx ? <StaffButton variant="primary" disabled={waiting || contribution.state !== "prepared"} onClick={() => void submitContribution()}>Sign and send</StaffButton> : null}
            {contribution?.state === "submitted" ? <StaffButton disabled={busy} onClick={() => void reconcileContribution()}>Check again</StaffButton> : null}
          </div>
          {contribution ? <IntentDetails intentId={contribution.intentId} state={contribution.state} nextAction={contribution.nextAction} transaction={contributionTx} /> : null}
        </Step>
        <Step title="Claim a prize">
          <TextField label="Prize pool code" value={poolKey} onChange={(e) => setPoolKey(e.target.value)} hint="0x and 64 characters." />
          <TextField label="Place in the list" inputMode="numeric" value={claimIndex} onChange={(e) => setClaimIndex(e.target.value)} hint="Starts at 0." />
          <TextField label="Amount in units" inputMode="numeric" value={claimAmount} onChange={(e) => setClaimAmount(e.target.value)} hint="1000000 units is 1 USDC." />
          <TextField label="Paid to" value={resolvedBeneficiary} onChange={(e) => setBeneficiary(e.target.value)} hint="Your own address unless you change it." />
          <TextField label="Proof codes" value={claimProof} onChange={(e) => setClaimProof(e.target.value)} hint="Separate them with spaces." />
          <div className="flex flex-wrap gap-2">
            <StaffButton disabled={waiting || !claimValid} onClick={() => void prepareClaim()}>{busy ? "Working" : "Prepare"}</StaffButton>
            {claim && claimTx ? <StaffButton variant="primary" disabled={waiting || claim.state !== "prepared"} onClick={() => void submitClaim()}>Sign and send</StaffButton> : null}
            {claim?.state === "submitted" ? <StaffButton disabled={busy} onClick={() => void reconcileClaim()}>Check again</StaffButton> : null}
          </div>
          {claim ? <IntentDetails intentId={claim.intentId} state={claim.state} nextAction={claim.nextAction} transaction={claimTx} /> : null}
        </Step>
      </div>
    </StaffCard>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"><h4 className="text-[16px] font-semibold leading-[22px]">{title}</h4>{children}</div>;
}

function IntentDetails({ intentId, state, nextAction, transaction }: { intentId: string; state: string; nextAction: string; transaction: AgonSyndicatePrizeTransactionView | null }) {
  return <StaffFacts rows={[["State", plainCode(state)], ["Next", plainCode(nextAction)], ["Reference", intentId, intentId], ...(transaction ? [["Action", plainCode(transaction.functionName)], ["Sent to", shortCode(transaction.to), transaction.to], ["Exact data", shortCode(transaction.data), transaction.data]] as [string, string, string?][] : [])]} />;
}
