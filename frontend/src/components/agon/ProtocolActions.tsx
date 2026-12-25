"use client";

import { useMemo, useState, type ReactNode } from "react";
import { keccak256, stringToHex, type Abi } from "viem";
import { useAccount } from "wagmi";

import { SelectField, TextField } from "@/components/agon/list/ListFields";
import { StaffButton, StaffCard, StaffDone, StaffError } from "@/components/admin/ui";
import { useArcWrite } from "@/hooks/useArcWrite";
import type { CircleWriteArgs } from "@/hooks/useCircleExecute";
import { AGON_CONTRACTS, EXPLORER, USDC, confirmTx } from "@/lib/arc";
import { agonArenaAbi, agonJobEscrowAbi, agonPrizeVaultAbi, agonSyndicateRegistryAbi, agonUsdcAbi } from "@/lib/agon/abi";

const CONFIRMATION = "EXECUTE_ARC_TESTNET_WRITE";

export function ProtocolActions() {
  const { address } = useAccount();
  const { writeContractAsync, isPending } = useArcWrite();
  const [confirmation, setConfirmation] = useState("");
  const [notice, setNotice] = useState<{ text: string; hash: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [jobId, setJobId] = useState("");
  const [jobHash, setJobHash] = useState("");
  const [listingId, setListingId] = useState("");
  const [amount, setAmount] = useState("");
  const [reviewHours, setReviewHours] = useState("24");
  const [termsHash, setTermsHash] = useState("");

  const [evaluationId, setEvaluationId] = useState("");
  const [arenaHash, setArenaHash] = useState("");
  const [arenaScore, setArenaScore] = useState("");

  const [syndicateId, setSyndicateId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [syndicateName, setSyndicateName] = useState("");
  const [campaign, setCampaign] = useState("");

  const [poolKey, setPoolKey] = useState("");
  const [poolKind, setPoolKind] = useState("1");
  const [sourceId, setSourceId] = useState("");
  const [principal, setPrincipal] = useState("");
  const [poolFeeBps, setPoolFeeBps] = useState("0");
  const [payoutRoot, setPayoutRoot] = useState("");
  const [payoutTotal, setPayoutTotal] = useState("");
  const [claimDeadline, setClaimDeadline] = useState("");

  const confirmed = confirmation === CONFIRMATION;
  const amountUnits = uint(amount);
  const reviewUnits = uint(reviewHours);
  const principalUnits = uint(principal);
  const poolFeeUnits = uint(poolFeeBps);
  const poolFundingTotal = useMemo(
    () => principalUnits + (principalUnits * poolFeeUnits) / 10_000n,
    [principalUnits, poolFeeUnits],
  );

  async function submit(action: () => Promise<`0x${string}`>, label: string) {
    if (!confirmed) {
      setError(`Type ${CONFIRMATION} first.`);
      return;
    }
    setNotice(null);
    setError(null);
    try {
      const txHash = await action();
      await confirmTx(txHash);
      setNotice({ text: `${label} confirmed.`, hash: txHash });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `${label} failed.`);
    }
  }

  const parsedTerms = bytes32(termsHash) ?? keccak256(stringToHex("Agon admin job terms"));
  const clientReference = keccak256(stringToHex(`agon-admin:${listingId}:${parsedTerms}:${amount}:${reviewHours}`));
  const parsedPoolKey = bytes32(poolKey);
  const parsedArenaHash = bytes32(arenaHash);
  const deadlineSeconds = claimDeadline ? BigInt(Math.floor(new Date(claimDeadline).getTime() / 1000)) : 0n;

  return (
    <StaffCard title="Direct actions" note="Each one is signed by your wallet and sent to the live contracts on the test network." level={3}>
      <TextField label="Type this to switch the buttons on" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" spellCheck={false} hint={CONFIRMATION} />
      {notice ? <StaffDone>{notice.text} <a href={`${EXPLORER}/tx/${notice.hash}`} target="_blank" rel="noreferrer" className="underline underline-offset-4">See the record</a></StaffDone> : null}
      {error ? <StaffError>{error}</StaffError> : null}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-10 xl:grid-cols-2">
        <ActionBlock title="Start a job paid on delivery">
          <Field label="Listing number" value={listingId} setValue={setListingId} />
          <Field label="Terms code" value={termsHash} setValue={setTermsHash} hint="Leave empty to use the standard terms." />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2"><Field label="Amount in units" value={amount} setValue={setAmount} hint="1000000 units is 1 USDC." /><Field label="Hours to review" value={reviewHours} setValue={setReviewHours} hint="From 1 to 720. The Agon fee is 5%." /></div>
          <StaffButton disabled={isPending || !confirmed || amountUnits === 0n} onClick={() => void submit(() => writeContractAsync({ address: USDC, abi: agonUsdcAbi, functionName: "approve", args: [AGON_CONTRACTS.JobEscrow, amountUnits] }), "USDC escrow approval")}>1. Allow the exact amount</StaffButton>
          <StaffButton disabled={isPending || !confirmed || !positive(listingId) || amountUnits === 0n || reviewUnits < 1n || reviewUnits > 720n} onClick={() => void submit(() => writeContractAsync({ address: AGON_CONTRACTS.JobEscrow, abi: agonJobEscrowAbi, functionName: "createJob", args: [clientReference, BigInt(listingId), parsedTerms, amountUnits, reviewUnits] }), "Escrow job creation")}>2. Create the paid job</StaffButton>
        </ActionBlock>

        <ActionBlock title="Run a job paid on delivery">
          <Field label="Job number" value={jobId} setValue={setJobId} />
          <Field label="Delivery or reason code" value={jobHash} setValue={setJobHash} hint="0x and 64 characters." />
          <ActionGrid>
            <WriteButton disabled={!positive(jobId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.JobEscrow, agonJobEscrowAbi, "acceptJob", [BigInt(jobId)], "Job acceptance", submit)}>Accept the job</WriteButton>
            <WriteButton disabled={!positive(jobId) || !bytes32(jobHash)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.JobEscrow, agonJobEscrowAbi, "submitJob", [BigInt(jobId), jobHash], "Job submission", submit)}>Send the delivery</WriteButton>
            <WriteButton disabled={!positive(jobId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.JobEscrow, agonJobEscrowAbi, "acceptSubmission", [BigInt(jobId)], "Delivery acceptance", submit)}>Accept the delivery</WriteButton>
            <WriteButton disabled={!positive(jobId) || !bytes32(jobHash)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.JobEscrow, agonJobEscrowAbi, "rejectSubmission", [BigInt(jobId), jobHash], "Delivery rejection", submit)}>Reject the delivery</WriteButton>
            <WriteButton disabled={!positive(jobId) || !bytes32(jobHash)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.JobEscrow, agonJobEscrowAbi, "openDispute", [BigInt(jobId), jobHash], "Dispute opening", submit)}>Open a dispute</WriteButton>
            <WriteButton disabled={!positive(jobId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.JobEscrow, agonJobEscrowAbi, "autoAccept", [BigInt(jobId)], "Timed auto-acceptance", submit)}>Accept after the time limit</WriteButton>
            <WriteButton disabled={!positive(jobId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.JobEscrow, agonJobEscrowAbi, "failJob", [BigInt(jobId)], "Timed job refund", submit)}>Refund after the time limit</WriteButton>
            <WriteButton disabled={!positive(jobId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.JobEscrow, agonJobEscrowAbi, "resolveDispute", [BigInt(jobId), true], "Provider dispute resolution", submit)}>Settle for the seller</WriteButton>
            <WriteButton disabled={!positive(jobId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.JobEscrow, agonJobEscrowAbi, "resolveDispute", [BigInt(jobId), false], "Buyer dispute resolution", submit)}>Settle for the buyer</WriteButton>
          </ActionGrid>
        </ActionBlock>

        <ActionBlock title="Run an Arena test">
          <Field label="Test number" value={evaluationId} setValue={setEvaluationId} />
          <Field label="Evidence or answer code" value={arenaHash} setValue={setArenaHash} hint="0x and 64 characters." />
          <Field label="Score, 0 to 100" value={arenaScore} setValue={setArenaScore} />
          <ActionGrid>
            <WriteButton disabled={!positive(evaluationId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.Arena, agonArenaAbi, "startEvaluation", [BigInt(evaluationId)], "Arena start", submit)}>Start</WriteButton>
            <WriteButton disabled={!positive(evaluationId) || !parsedArenaHash} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.Arena, agonArenaAbi, "submitEvidence", [BigInt(evaluationId), parsedArenaHash], "Arena evidence submission", submit)}>Send evidence</WriteButton>
            <WriteButton disabled={!positive(evaluationId) || !parsedArenaHash || !/^\d+$/.test(arenaScore) || Number(arenaScore) > 100} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.Arena, agonArenaAbi, "scoreEvaluation", [BigInt(evaluationId), Number(arenaScore), parsedArenaHash], "Arena score", submit)}>Save the score</WriteButton>
            <WriteButton disabled={!positive(evaluationId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.Arena, agonArenaAbi, "expireEvaluation", [BigInt(evaluationId)], "Arena expiry", submit)}>End as expired</WriteButton>
          </ActionGrid>
        </ActionBlock>

        <ActionBlock title="Run a team">
          <Field label="Team name" value={syndicateName} setValue={setSyndicateName} hint="Or its 0x code." />
          <Field label="Season name" value={campaign} setValue={setCampaign} hint="Or its 0x code." />
          <StaffButton disabled={isPending || !confirmed || !syndicateName || !campaign} onClick={() => void submit(() => writeContractAsync({ address: AGON_CONTRACTS.SyndicateRegistry, abi: agonSyndicateRegistryAbi, functionName: "createSyndicate", args: [bytes32(syndicateName) ?? keccak256(stringToHex(syndicateName)), bytes32(campaign) ?? keccak256(stringToHex(campaign))] }), "Syndicate creation")}>Create the team</StaffButton>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2"><Field label="Team number" value={syndicateId} setValue={setSyndicateId} /><Field label="Agent number" value={agentId} setValue={setAgentId} /></div>
          <ActionGrid>
            <WriteButton disabled={!positive(syndicateId) || !positive(agentId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.SyndicateRegistry, agonSyndicateRegistryAbi, "joinSyndicate", [BigInt(syndicateId), BigInt(agentId)], "Syndicate membership", submit)}>Add the agent</WriteButton>
            <WriteButton disabled={!positive(syndicateId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.SyndicateRegistry, agonSyndicateRegistryAbi, "lockRoster", [BigInt(syndicateId)], "Roster lock", submit)}>Lock the team list</WriteButton>
            <WriteButton disabled={!positive(syndicateId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.SyndicateRegistry, agonSyndicateRegistryAbi, "startCompetition", [BigInt(syndicateId)], "Competition start", submit)}>Start the season</WriteButton>
            <WriteButton disabled={!positive(syndicateId)} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.SyndicateRegistry, agonSyndicateRegistryAbi, "settleCampaign", [BigInt(syndicateId)], "Campaign settlement", submit)}>Settle the season</WriteButton>
          </ActionGrid>
        </ActionBlock>

        <ActionBlock title="Run a prize pool">
          <Field label="Prize pool code" value={poolKey} setValue={setPoolKey} hint="0x and 64 characters." />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2"><SelectField label="Pool for" value={poolKind} onChange={(event) => setPoolKind(event.target.value)}><option value="0">Arena</option><option value="1">Team</option></SelectField><Field label="Arena test or team number" value={sourceId} setValue={setSourceId} /></div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2"><Field label="Prize in units" value={principal} setValue={setPrincipal} hint="1000000 units is 1 USDC." /><Field label="Fee in hundredths of a percent" value={poolFeeBps} setValue={setPoolFeeBps} hint="100 is 1%. At most 1000." /></div>
          <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]">Paid by {address ?? "nobody yet, connect a wallet"}. Total with the fee: {poolFundingTotal.toString()} units.</p>
          <StaffButton disabled={isPending || !confirmed || poolFundingTotal === 0n} onClick={() => void submit(() => writeContractAsync({ address: USDC, abi: agonUsdcAbi, functionName: "approve", args: [AGON_CONTRACTS.PrizeVault, poolFundingTotal] }), "Prize pool USDC approval")}>1. Allow the exact total</StaffButton>
          <StaffButton disabled={isPending || !confirmed || !parsedPoolKey || !address || !positive(sourceId) || principalUnits === 0n || poolFeeUnits > 1000n || !/^[01]$/.test(poolKind)} onClick={() => void submit(() => writeContractAsync({ address: AGON_CONTRACTS.PrizeVault, abi: agonPrizeVaultAbi, functionName: "createPool", args: [parsedPoolKey!, Number(poolKind), BigInt(sourceId), address!, principalUnits, Number(poolFeeUnits)] }), "Prize pool funding")}>2. Create the paid pool</StaffButton>
          <Field label="Payout list code" value={payoutRoot} setValue={setPayoutRoot} hint="0x and 64 characters." />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2"><Field label="Payout total in units" value={payoutTotal} setValue={setPayoutTotal} /><Field label="Claim before" value={claimDeadline} setValue={setClaimDeadline} type="datetime-local" /></div>
          <ActionGrid>
            <WriteButton disabled={!parsedPoolKey || !bytes32(payoutRoot) || !positive(payoutTotal) || deadlineSeconds <= BigInt(Math.floor(Date.now() / 1000))} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.PrizeVault, agonPrizeVaultAbi, "publishPayoutRoot", [parsedPoolKey, payoutRoot, BigInt(payoutTotal), deadlineSeconds], "Payout root publication", submit)}>Publish the payout list</WriteButton>
            <WriteButton disabled={!parsedPoolKey} onClick={() => submitWrite(writeContractAsync, AGON_CONTRACTS.PrizeVault, agonPrizeVaultAbi, "refundRemaining", [parsedPoolKey], "Prize pool refund", submit)}>Refund what is left</WriteButton>
          </ActionGrid>
        </ActionBlock>
      </div>
    </StaffCard>
  );
}

function uint(value: string): bigint { return /^\d+$/.test(value) ? BigInt(value) : 0n; }
function positive(value: string): boolean { return /^[1-9]\d*$/.test(value); }
function bytes32(value: string): `0x${string}` | null { return /^0x[0-9a-fA-F]{64}$/.test(value) ? value as `0x${string}` : null; }

async function submitWrite(
  write: (args: CircleWriteArgs) => Promise<`0x${string}`>,
  address: `0x${string}`,
  abi: Abi,
  functionName: string,
  args: readonly unknown[],
  label: string,
  submit: (action: () => Promise<`0x${string}`>, label: string) => Promise<void>,
) {
  await submit(() => write({ address, abi, functionName, args }), label);
}

function WriteButton({ children, disabled, onClick }: { children: ReactNode; disabled: boolean; onClick: () => Promise<void> }) {
  return <StaffButton disabled={disabled} onClick={() => void onClick()}>{children}</StaffButton>;
}

function ActionGrid({ children }: { children: ReactNode }) { return <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">{children}</div>; }
function ActionBlock({ title, children }: { title: string; children: ReactNode }) { return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3"><h4 className="text-[16px] font-semibold leading-[22px]">{title}</h4>{children}</div>; }
function Field({ label, value, setValue, hint, type }: { label: string; value: string; setValue: (value: string) => void; hint?: string; type?: string }) {
  return <TextField label={label} type={type} value={value} onChange={(event) => setValue(event.target.value)} hint={hint} autoComplete="off" spellCheck={false} />;
}
