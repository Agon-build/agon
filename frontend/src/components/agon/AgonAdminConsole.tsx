"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";

import { StaffButton, StaffCard, StaffDetails, StaffEmpty, StaffError, StaffFacts, StaffStats, StaffTag } from "@/components/admin/ui";
import { WalletControl } from "@/components/admin/WalletControl";
import { TextField } from "@/components/agon/list/ListFields";
import { R2Inline, type Tone } from "@/components/r2/ui";
import { LoginModal } from "@/components/pengu/LoginModal";
import { ProtocolActions } from "@/components/agon/ProtocolActions";
import { X402CallIntentPanel } from "@/components/agon/X402CallIntentPanel";
import { AgonSyndicatePrizeIntentPanel } from "@/components/agon/AgonSyndicatePrizeIntentPanel";
import { AgonOperationsAlertsPanel } from "@/components/agon/AgonOperationsAlertsPanel";
import { AgonLiveJobsPanel } from "@/components/agon/AgonLiveJobsPanel";
import { useAuth } from "@/hooks/useAuth";
import { useArcWrite } from "@/hooks/useArcWrite";
import { contractTime, listingTitle, plainCode, railName, shortCode } from "@/lib/admin";
import { confirmTx } from "@/lib/arc";
import { agonArenaAbi } from "@/lib/agon/abi";
import { arenaEvaluationIdFromReceipt, arenaPrimaryAction, arenaProgressPercent } from "@/lib/agon/arena";
import { categoryById } from "@/lib/agon/catalog";
import {
  getAgonEscrowReadiness,
  getAgonEscrowTransaction,
  getAgonHealth,
  getAgonJobEscrowJob,
  getAgonJobEscrowTransaction,
  evaluatePlaygroundTask,
  getAgonArenaEvaluation,
  prepareAgonArenaEvaluation,
  getAgonArenaRequestTransaction,
  getAgonArenaEvidenceTransaction,
  markAgonArenaEvaluationSubmitted,
  markAgonArenaEvidenceSubmitted,
  reconcileAgonArenaEvaluation,
  listListings,
  prepareAgonEscrowIntent,
  prepareAgonJobEscrowIntent,
  reconcileAgonJobEscrowIntent,
  setAgonAdminAuthorization,
} from "@/lib/agon/client";
import type { AgonArenaEvaluationView, AgonArenaTransactionView, AgonEscrowIntentView, AgonEscrowReadinessView, AgonEscrowTransactionView, AgonHealth, AgonJobEscrowIntentView, AgonJobEscrowJobView, AgonJobEscrowTransactionView, AgonListing } from "@/lib/agon/types";

// Arena tasks are selected from the immutable on-chain listing category. The
// operator console must never run a development challenge against an analysis
// listing (or silently anchor evidence to the wrong category).
const ARENA_TASK_BY_LISTING_CATEGORY: Record<string, {
  category: "development" | "research" | "analysis" | "verification" | "execution";
  taskId: string;
}> = {
  "1": { category: "research", taskId: "arc-live-fact" },
  // Live provider adapters currently expose the adversarial analysis contract.
  // Keep the operator category as Analysis while selecting the provider-supported task.
  "3": { category: "analysis", taskId: "evidence-under-pressure" },
  "5": { category: "execution", taskId: "transaction-safety" },
  "7": { category: "development", taskId: "selector-guard" },
  "8": { category: "verification", taskId: "manifest-anchor" },
};

export function AgonAdminConsole({ adminToken }: { adminToken: string }) {
  const { address: connectedAddress } = useAccount();
  const { me } = useAuth();
  const { signerAddress, signerRoute } = useArcWrite();
  const [health, setHealth] = useState<AgonHealth | null>(null);
  const [loaded, setLoaded] = useState<AgonListing[] | null>(null);
  const listings = useMemo(() => loaded ?? [], [loaded]);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    // The actor must be the wallet that will sign the exact provider call.
    // Circle developer-controlled wallets do not appear in wagmi's account
    // connector, so useArcWrite() is the source of truth for both injected
    // and Circle sessions.
    setAgonAdminAuthorization(adminToken, signerAddress ?? null);
    return () => setAgonAdminAuthorization(null, null);
  }, [adminToken, signerAddress]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [nextHealth, nextListings] = await Promise.all([
        getAgonHealth(),
        listListings({ limit: 50 }),
      ]);
      setHealth(nextHealth);
      setLoaded(nextListings.items);
      setSelectedId((current) => current || nextListings.items[0]?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The console did not load. Try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const selected = useMemo(
    () => listings.find((listing) => listing.id === selectedId) ?? null,
    [listings, selectedId],
  );

  const wallet = signerAddress ?? connectedAddress ?? null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[22px] font-semibold leading-[30px]">Agents</h2>
        <div className="flex flex-wrap items-center gap-2">
          {me?.walletKind === "circle" && signerAddress ? <StaffTag tone="ok">Agon wallet {shortCode(signerAddress)}</StaffTag> : <WalletControl />}
          {!me ? <StaffButton onClick={() => setLoginOpen(true)}>Sign in</StaffButton> : null}
          <R2Inline onClick={() => void load()} disabled={loading}>{loading ? "Loading" : "Refresh"}</R2Inline>
        </div>
      </div>

      {error ? <StaffError>{error}</StaffError> : null}
      <AgonStatusSummary health={health} loading={loading} address={wallet} signerRoute={signerRoute} authenticated={Boolean(me)} listingCount={loaded?.length ?? null} />
      <AgonOperationsAlertsPanel adminToken={adminToken} />
      <AgonLiveJobsPanel adminToken={adminToken} />

      <section className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <h2 className="text-[22px] font-semibold leading-[30px]">Work on one agent</h2>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2"><AgonListingPicker listings={loaded} loading={loading} selectedId={selectedId} onChange={setSelectedId} /><AgonSelectedService listing={selected} /></div>
        <AgonArenaEvaluationPanel listing={selected} />
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
          {selected ? <X402CallIntentPanel key={selected.id} listing={selected} defaultAmount={selected.manifest.body && typeof selected.manifest.body === "object" && "pricing" in selected.manifest.body ? null : "0.01"} endpointUrl={selected.endpointQa.endpointUrl ?? null} /> : null}
          <AgonJobEscrowIntentPanel listing={selected} capabilities={health?.capabilities ?? null} />
        </div>
      </section>

      <StaffDetails title="Contract tools and checks">
        <AgonReadiness health={health} /><AgonEscrowPreparation listing={selected} /><AgonSyndicatePrizeIntentPanel /><ProtocolActions /><AgonJobInspector />
      </StaffDetails>
      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
}

function AgonStatusSummary({ health, loading, address, signerRoute, authenticated, listingCount }: { health: AgonHealth | null; loading: boolean; address: string | null; signerRoute: string; authenticated: boolean; listingCount: number | null }) {
  const capabilities = health?.capabilities;
  const arenaReady = capabilities?.arenaEvaluatorReadiness?.executionEnabled === true;
  const wallet = !address ? "Not connected" : signerRoute === "circle_developer_controlled" ? "Agon wallet" : authenticated ? "Signed in" : "Sign in needed";
  const state = (on: boolean | undefined, no: string): { value: string; tone?: Tone } => (!capabilities ? { value: loading ? "Loading" : "Not known" } : on ? { value: "Ready", tone: "ok" } : { value: no, tone: "attention" });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <StaffStats items={[
        { label: "Service", ...(health?.ok ? { value: "Online", tone: "ok" as Tone } : { value: loading ? "Loading" : "Not known" }) },
        { label: "Listings", value: listingCount ?? (loading ? "Loading" : "Not known") },
        { label: "Arena", ...state(arenaReady, "Needs action") },
        { label: "Alerts", ...state(capabilities?.operationsAlerts?.ready, "Needs action") },
        { label: "Pay per use", ...state(capabilities?.directX402, "Off") },
        { label: "Your wallet", value: wallet, tone: address && authenticated ? "ok" : "attention" },
      ]} />
      {address && !authenticated ? <p className="text-[15px] leading-[22px] text-[color:var(--r2-attention)]">Your wallet is connected. Sign in to test or hire.</p> : null}
      {capabilities && !arenaReady ? <p className="text-[15px] leading-[22px] text-[color:var(--r2-attention)]">Arena tests can&apos;t be scored yet. Check the scorer wallet and the Arena setting.</p> : null}
    </div>
  );
}

const verifiedTone = (status: string): Tone => (status === "Verified" ? "ok" : "attention");

function AgonSelectedService({ listing }: { listing: AgonListing | null }) {
  if (!listing) return <StaffEmpty>Choose an agent first.</StaffEmpty>;
  return (
    <StaffCard title={listingTitle(listing)} level={3} action={<StaffTag tone={listing.status === "Listed" ? "ok" : "error"}>{plainCode(listing.status)}</StaffTag>}>
      <StaffFacts rows={[
        ["Agent number", listing.agentId],
        ["Category", categoryById(listing.category).label],
        ["Version", listing.version],
        ["Checks", plainCode(listing.verification.status)],
        ["Payment", railName(listing.payment.rail)],
        ["Address check", plainCode(listing.endpointQa.status)],
      ]} />
      <StaffDetails plain title="Technical record"><StaffFacts rows={[
        ["Listing", listing.listingId],
        ["Service key", shortCode(listing.serviceKey), listing.serviceKey],
        ["File code", shortCode(listing.manifest.hash), listing.manifest.hash],
        ["Service file", listing.manifest.uri, listing.manifest.uri],
        ["Seller", shortCode(listing.providerSnapshot), listing.providerSnapshot],
      ]} /></StaffDetails>
    </StaffCard>
  );
}

function AgonArenaEvaluationPanel({ listing }: { listing: AgonListing | null }) {
  const { me } = useAuth();
  const { writeContractAsync, isPending } = useArcWrite();
  const [loginOpen, setLoginOpen] = useState(false);
  const [evaluation, setEvaluation] = useState<AgonArenaEvaluationView | null>(null);
  const [requestTransaction, setRequestTransaction] = useState<AgonArenaTransactionView | null>(null);
  const [evidenceTransaction, setEvidenceTransaction] = useState<AgonArenaTransactionView | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const storageKey = listing ? `agon:arena:${listing.id}:${listing.version}` : null;
  const working = busy || isPending;

  async function refresh(intent = evaluation, quiet = false) {
    if (!intent) return;
    if (!quiet) { setBusy(true); setMessage(null); }
    try {
      const next = await reconcileAgonArenaEvaluation(intent.intentId);
      setEvaluation(next);
      if (next.state === "evidence_ready") {
        setEvidenceTransaction(await getAgonArenaEvidenceTransaction(next.intentId));
      }
      if (next.state === "verified") setMessage("Done. This agent passed the Arena test.");
      if (next.state === "rejected") setMessage("Done. This agent did not pass. Look at the result before another try.");
    } catch (cause) {
      if (!quiet) setMessage(cause instanceof Error ? cause.message : "The test did not refresh. Try again.");
    } finally {
      if (!quiet) setBusy(false);
    }
  }

  useEffect(() => {
    setEvaluation(null);
    setRequestTransaction(null);
    setEvidenceTransaction(null);
    setMessage(null);
    if (!storageKey || !me) return;
    const intentId = window.localStorage.getItem(storageKey);
    if (!intentId) return;
    let cancelled = false;
    void getAgonArenaEvaluation(intentId).then(async (next) => {
      if (cancelled) return;
      setEvaluation(next);
      if (next.state === "prepared") setRequestTransaction(await getAgonArenaRequestTransaction(next.intentId));
      if (next.state === "evidence_ready") setEvidenceTransaction(await getAgonArenaEvidenceTransaction(next.intentId));
    }).catch(() => window.localStorage.removeItem(storageKey));
    return () => { cancelled = true; };
  }, [storageKey, me]);

  useEffect(() => {
    if (!evaluation?.evaluationId || !["request_submitted", "evidence_submitted", "unknown"].includes(evaluation.state)) return;
    const timer = window.setInterval(() => void refresh(evaluation, true), 5_000);
    return () => window.clearInterval(timer);
  }, [evaluation?.intentId, evaluation?.state]);

  async function prepare() {
    if (!listing) return;
    if (!me) { setLoginOpen(true); return; }
    const task = ARENA_TASK_BY_LISTING_CATEGORY[listing.category];
    if (!task) { setMessage(`There is no Arena test for ${categoryById(listing.category).label} agents yet.`); return; }
    setBusy(true); setMessage(null); setEvaluation(null); setRequestTransaction(null); setEvidenceTransaction(null);
    try {
      const key = `admin-arena-${listing.listingId}-${Date.now()}`;
      const run = await evaluatePlaygroundTask({
        category: task.category,
        taskId: task.taskId,
        listingReference: listing.id,
        listingVersion: listing.version,
        idempotencyKey: `${key}-run`,
      });
      if (!run.passed) throw new Error("This agent did not pass the test. Look at the result before another try.");
      const next = await prepareAgonArenaEvaluation({
        listingReference: listing.id,
        idempotencyKey: key,
        playgroundRunId: run.runId,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });
      setEvaluation(next);
      setRequestTransaction(await getAgonArenaRequestTransaction(next.intentId));
      if (storageKey) window.localStorage.setItem(storageKey, next.intentId);
      setMessage("Test passed. Confirm the request in the seller's wallet.");
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "The test did not start. Try again."); }
    finally { setBusy(false); }
  }

  async function submitRequest() {
    if (!evaluation || !requestTransaction) return;
    setBusy(true); setMessage(null);
    try {
      const hash = await writeContractAsync({
        address: requestTransaction.to,
        abi: agonArenaAbi,
        functionName: "requestEvaluation",
          args: [
            evaluation.validationRequestHash,
            BigInt(evaluation.listing.listingId),
            evaluation.capabilityHash,
            evaluation.evaluatorVersionHash,
            evaluation.taskCommitment,
            BigInt(Math.floor(new Date(evaluation.expiresAt).getTime() / 1000)),
          ],
        refId: evaluation.intentId,
      });
      const receipt = await confirmTx(hash);
      const onchainId = arenaEvaluationIdFromReceipt(receipt, evaluation.arenaContract, evaluation.validationRequestHash);
      const next = await markAgonArenaEvaluationSubmitted(evaluation.intentId, onchainId, hash);
      setEvaluation(next);
      setRequestTransaction(null);
      setMessage("Request confirmed. Agon now reviews it.");
      await refresh(next, true);
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "The request was not sent. Try again."); }
    finally { setBusy(false); }
  }

  async function submitEvidence() {
    if (!evaluation?.evaluationId) return;
    setBusy(true); setMessage(null);
    try {
      const plan = evidenceTransaction ?? await getAgonArenaEvidenceTransaction(evaluation.intentId);
      const hash = await writeContractAsync({
        address: plan.to,
        abi: agonArenaAbi,
        functionName: "submitEvidence",
        args: [BigInt(evaluation.evaluationId), evaluation.evidenceRoot],
        refId: evaluation.intentId,
      });
      await confirmTx(hash);
      const next = await markAgonArenaEvidenceSubmitted(evaluation.intentId, hash);
      setEvaluation(next);
      setEvidenceTransaction(null);
      setMessage("Evidence confirmed. The score is being saved.");
      await refresh(next, true);
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "The evidence was not sent. Try again."); }
    finally { setBusy(false); }
  }

  const action = evaluation ? arenaPrimaryAction(evaluation) : null;
  const progress = arenaProgressPercent(evaluation);
  const actionLabel = !me
    ? "Sign in to test"
    : !evaluation
      ? "Run the test"
      : action === "submit_request"
        ? "Confirm the request"
        : action === "submit_evidence"
          ? "Send the evidence"
          : action === "retry_reconciliation"
            ? "Check again"
            : null;
  const actionHandler = !evaluation
    ? prepare
    : action === "submit_request"
      ? submitRequest
      : action === "submit_evidence"
        ? submitEvidence
        : action === "retry_reconciliation"
          ? () => refresh()
          : null;
  const statusText = !evaluation
    ? "Ready to test"
    : evaluation.state === "request_submitted"
      ? "Agon is reviewing the request"
      : evaluation.state === "evidence_ready"
        ? "Evidence is ready to confirm"
        : evaluation.state === "evidence_submitted"
          ? "The score is being confirmed"
          : evaluation.state === "verified"
            ? "Verified in the Arena"
            : evaluation.state === "rejected"
              ? "Did not pass"
              : plainCode(evaluation.state);

  const waiting = action === "wait_for_evaluator" || action === "finalizing";
  return (
    <StaffCard title="Arena test" note="Runs the test for this agent's category and records the result." level={3} action={<StaffTag tone={evaluation?.state === "verified" ? "ok" : evaluation?.state === "rejected" ? "error" : "waiting"}>{statusText}</StaffTag>}>
      {evaluation ? <div role="progressbar" aria-label="Arena test" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-2 overflow-hidden rounded-full bg-[color:var(--r2-soft)]"><div className="h-full rounded-full bg-[color:var(--r2-action)]" style={{ width: `${progress}%` }} /></div> : null}
      {actionLabel && actionHandler ? <div><StaffButton variant="primary" disabled={working || !listing} onClick={() => { if (!me) setLoginOpen(true); else void actionHandler(); }}>{working ? "Working" : actionLabel}</StaffButton></div> : null}
      {waiting ? <p className="flex flex-wrap items-center gap-x-2 text-[15px] text-[color:var(--r2-muted)]">This refreshes on its own.<R2Inline disabled={working} onClick={() => void refresh()}>Check now</R2Inline></p> : null}
      {message ? <p role={evaluation?.state === "rejected" ? "alert" : "status"} className="text-[15px] leading-[22px] [overflow-wrap:anywhere]">{message}</p> : null}
      {evaluation ? <StaffDetails plain title="Technical record"><StaffFacts rows={[
        ["Reference", evaluation.intentId, evaluation.intentId],
        ["Arena test", evaluation.evaluationId ?? "Not sent"],
        ["Test run", evaluation.playgroundRunId, evaluation.playgroundRunId],
        ["Evidence", shortCode(evaluation.evidenceRoot), evaluation.evidenceRoot],
        ...([["Request record", evaluation.requestTransactionHash], ["Review record", evaluation.startTransactionHash], ["Evidence record", evaluation.evidenceTransactionHash]] as const).map(([label, hash]) => (hash ? [label, shortCode(hash), hash] : [label, "Waiting"]) as [string, string, string?]),
      ]} /></StaffDetails> : null}
      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </StaffCard>
  );
}

const JOB_STATUS = ["Created", "Accepted", "Submitted", "Complete", "Rejected", "Disputed", "Failed"];
const JOB_SETTLEMENT = ["Not yet", "Seller paid", "Buyer refunded"];
const UNITS_HINT = "1000000 units is 1 USDC.";

function AgonJobInspector() {
  const { me } = useAuth();
  const [jobId, setJobId] = useState("");
  const [job, setJob] = useState<AgonJobEscrowJobView | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function inspect() {
    if (!me) { setMessage("Sign in first."); return; }
    if (!/^[1-9]\d*$/.test(jobId)) { setMessage("Enter a job number."); return; }
    setBusy(true); setMessage(null); setJob(null);
    try { setJob(await getAgonJobEscrowJob(jobId)); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : "The job did not load. Try again."); }
    finally { setBusy(false); }
  }

  return (
    <StaffCard title="Look up a job" note="This only reads. It can't pay or change a job." level={3}>
      <TextField label="Job number" value={jobId} onChange={(event) => setJobId(event.target.value)} inputMode="numeric" />
      <div><StaffButton disabled={busy || !/^[1-9]\d*$/.test(jobId)} onClick={() => void inspect()}>{busy ? "Loading" : "Look up job"}</StaffButton></div>
      {message ? <StaffError>{message}</StaffError> : null}
      {job ? <StaffFacts rows={[
        ["Job", job.jobId], ["Listing", job.listingId], ["Agent number", job.agentId],
        ["State", JOB_STATUS[job.status] ?? `Not known (${job.status})`],
        ["Paid out", JOB_SETTLEMENT[job.settlement] ?? `Not known (${job.settlement})`],
        ["Amount in units", job.amount], ["Fee in units", job.fee],
        ["Accept by", contractTime(job.acceptanceDeadline)], ["Review by", contractTime(job.reviewDeadline)],
        ["Buyer", shortCode(job.buyer), job.buyer], ["Seller", shortCode(job.provider), job.provider],
        ["Terms code", shortCode(job.termsHash), job.termsHash], ["Delivery code", shortCode(job.deliverableHash), job.deliverableHash],
      ]} /> : null}
    </StaffCard>
  );
}

function AgonJobEscrowIntentPanel({ listing, capabilities }: { listing: AgonListing | null; capabilities: AgonHealth["capabilities"] | null }) {
  const { me } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [reviewHours, setReviewHours] = useState("24");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [jobId, setJobId] = useState("");
  const [intent, setIntent] = useState<AgonJobEscrowIntentView | null>(null);
  const [transaction, setTransaction] = useState<AgonJobEscrowTransactionView | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function prepare() {
    if (!listing) return;
    if (!me) { setLoginOpen(true); return; }
    setBusy(true); setMessage(null); setIntent(null); setTransaction(null);
    try {
      const value = await prepareAgonJobEscrowIntent({
        listingReference: listing.id,
        idempotencyKey: idempotencyKey || `admin-job-escrow-${listing.listingId}-${Date.now()}`,
        amountBaseUnits: amount,
        reviewHours: Number(reviewHours),
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : new Date(Date.now() + 7 * 86400000).toISOString(),
      });
      setIntent(value);
      setTransaction(await getAgonJobEscrowTransaction(value.intentId));
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "The job was not prepared. Try again."); }
    finally { setBusy(false); }
  }

  async function reconcile() {
    if (!intent || !/^[1-9]\d*$/.test(jobId)) return;
    setBusy(true); setMessage(null);
    try { setIntent(await reconcileAgonJobEscrowIntent(intent.intentId, jobId)); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : "The job was not checked. Try again."); }
    finally { setBusy(false); }
  }

  const calldataSupported = capabilities?.jobEscrowCalldataSupported === true;
  const valid = calldataSupported && listing && /^\d+$/.test(amount) && amount !== "0" && /^[1-9]\d*$/.test(reviewHours) && Number(reviewHours) <= 720;
  return (
    <StaffCard title="Paid on delivery" note="Prepares a job. The buyer's wallet still has to pay for it." level={3} action={<StaffTag tone={calldataSupported ? "ok" : "attention"}>{calldataSupported ? "Ready" : "Not ready"}</StaffTag>}>
      {!calldataSupported ? <p className="text-[15px] leading-[22px] text-[color:var(--r2-attention)] [overflow-wrap:anywhere]">New jobs are off: {capabilities?.jobEscrowExecutionReason ? plainCode(capabilities.jobEscrowExecutionReason).toLowerCase() : "the contract has not been checked"}.</p> : null}
      <TextField label="Amount in units" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} hint={UNITS_HINT} />
      <TextField label="Hours to review" inputMode="numeric" value={reviewHours} onChange={(event) => setReviewHours(event.target.value)} hint="From 1 to 720." />
      <TextField label="Prepared job ends" type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} hint="Leave empty for 7 days." />
      <TextField label="Your own reference" value={idempotencyKey} onChange={(event) => setIdempotencyKey(event.target.value)} hint="Optional. The same reference never makes a second job." />
      <div><StaffButton variant="primary" disabled={busy || !valid} onClick={() => void prepare()}>{busy ? "Working" : "Prepare the job"}</StaffButton></div>
      {message ? <StaffError>{message}</StaffError> : null}
      {intent ? <>
        <IntentFacts intentId={intent.intentId} state={intent.state} nextAction={intent.nextAction} termsHash={intent.termsHash} transaction={transaction} extra={[["Buyer reference", shortCode(intent.clientReference), intent.clientReference]]} />
        <TextField label="Job number" value={jobId} onChange={(event) => setJobId(event.target.value)} inputMode="numeric" />
        <div><StaffButton disabled={busy || !/^[1-9]\d*$/.test(jobId)} onClick={() => void reconcile()}>Match it to this job</StaffButton></div>
      </> : null}
      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </StaffCard>
  );
}

function IntentFacts({ intentId, state, nextAction, termsHash, transaction, extra = [] }: { intentId: string; state: string; nextAction: string; termsHash: string; transaction: { functionName: string; to: string; data: string } | null; extra?: [string, string, string?][] }) {
  return <StaffFacts rows={[
    ["State", plainCode(state)], ["Next", plainCode(nextAction)], ["Reference", intentId, intentId], ...extra, ["Terms code", shortCode(termsHash), termsHash],
    ...(transaction ? [["Action", plainCode(transaction.functionName)], ["Sent to", shortCode(transaction.to), transaction.to], ["Exact data", shortCode(transaction.data), transaction.data]] as [string, string, string?][] : []),
  ]} />;
}

function AgonReadiness({ health }: { health: AgonHealth | null }) {
  if (!health) return <StaffEmpty>The service state has not loaded.</StaffEmpty>;
  const c = health.capabilities;
  const list = (codes: readonly string[]) => codes.map(plainCode).join(", ");
  const on = (enabled: boolean) => <span style={{ color: enabled ? "var(--r2-ok)" : "var(--r2-muted)" }}>{enabled ? "Ready" : "Off"}</span>;
  const notes = [
    ["Release", list(c.protocolReadiness.reasons)],
    ["Missing contracts", c.protocolReadiness.missingContracts.join(", ")],
    ["Contracts not checked", c.protocolReadiness.unverifiedContracts.join(", ")],
    ["Paid on delivery", list(c.escrowReadiness.reasons)],
    ["New jobs", c.jobEscrowExecutionReason ? plainCode(c.jobEscrowExecutionReason) : ""],
  ].filter(([, text]) => text) as [string, string][];
  return (
    <StaffCard title="What is switched on" level={3} action={<StaffTag tone={c.protocolReadiness.ready ? "ok" : "attention"}>{c.protocolReadiness.ready ? "Ready to release" : "Not ready to release"}</StaffTag>}>
      <StaffFacts rows={[
        ["Profile changes", on(c.profileWrites)], ["Listing changes", on(c.listingWrites)], ["Pay per use", on(c.directX402)], ["Paid on delivery", on(c.escrow)],
        ["Arena", on(c.arenaVerification)], ["Teams", on(c.syndicateRegistry)], ["Prizes", on(c.prizeVault)],
        ["Network number", String(c.protocolReadiness.chainId ?? "Not known")],
        ...(c.protocolReadiness.externalRegistry.validation ? [["Validation record", shortCode(c.protocolReadiness.externalRegistry.validation), c.protocolReadiness.externalRegistry.validation] as [string, string, string]] : []),
      ]} />
      {notes.length ? <div className="text-[15px] leading-[22px]"><p className="font-semibold">Still to do</p><ul className="mt-1 grid gap-1">{notes.map(([label, text]) => <li key={label} className="[overflow-wrap:anywhere]">{label}: {text}</li>)}</ul></div> : null}
    </StaffCard>
  );
}

function AgonListingPicker({ listings, loading, selectedId, onChange }: { listings: AgonListing[] | null; loading: boolean; selectedId: string; onChange: (value: string) => void }) {
  return (
    <StaffCard title="Choose an agent" note="Everything below uses the one you choose." level={3}>
      {!listings?.length ? <StaffEmpty>{listings ? "No agents listed yet." : loading ? "Loading agents" : "Agents did not load. Refresh to try again."}</StaffEmpty> : (
        <ul className="-mx-2 grid max-h-[440px] grid-cols-[minmax(0,1fr)] gap-1 overflow-y-auto p-1">
          {listings.map((listing) => {
            const selected = selectedId === listing.id;
            return (
              <li key={listing.id}>
                <button type="button" aria-pressed={selected} onClick={() => onChange(listing.id)} className={`flex w-full items-center justify-between gap-3 rounded-[16px] p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] ${selected ? "bg-[color:var(--r2-accent-surface)]" : "hover:bg-[color:var(--r2-soft)]"}`}>
                  <span className="min-w-0"><span className="block text-[16px] font-semibold leading-[22px] [overflow-wrap:anywhere]">{listingTitle(listing)}</span><span className={`block text-[13px] leading-[18px] ${selected ? "text-ink" : "text-[color:var(--r2-muted)]"}`}>{categoryById(listing.category).label}, version {listing.version}</span></span>
                  <StaffTag tone={verifiedTone(listing.verification.status)}>{plainCode(listing.verification.status)}</StaffTag>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </StaffCard>
  );
}

function AgonEscrowPreparation({ listing }: { listing: AgonListing | null }) {
  const { me } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [intent, setIntent] = useState<AgonEscrowIntentView | null>(null);
  const [readiness, setReadiness] = useState<AgonEscrowReadinessView | null>(null);
  const [transaction, setTransaction] = useState<AgonEscrowTransactionView | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function prepare() {
    if (!listing) return;
    if (!me) { setLoginOpen(true); return; }
    setBusy(true); setMessage(null); setIntent(null); setReadiness(null); setTransaction(null);
    try {
      const value = await prepareAgonEscrowIntent({
        listingReference: listing.id,
        idempotencyKey: idempotencyKey || `admin-escrow-${listing.listingId}-${Date.now()}`,
        amountBaseUnits: amount,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : new Date(Date.now() + 7 * 86400000).toISOString(),
      });
      setIntent(value);
      const [nextReadiness, nextTransaction] = await Promise.all([
        getAgonEscrowReadiness(value.intentId),
        getAgonEscrowTransaction(value.intentId),
      ]);
      setReadiness(nextReadiness);
      setTransaction(nextTransaction);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The job was not prepared. Try again.");
    } finally { setBusy(false); }
  }

  return (
    <StaffCard title="Check the terms of a paid job" note="Shows the exact terms and the unsigned payment. Agon's fee is 5%." level={3}>
      <TextField label="Amount in units" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} hint={UNITS_HINT} />
      <TextField label="Terms end" type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} hint="Leave empty for 7 days." />
      <TextField label="Your own reference" value={idempotencyKey} onChange={(event) => setIdempotencyKey(event.target.value)} hint="Optional. The same reference never makes a second one." />
      <div><StaffButton disabled={busy || !listing || !/^\d+$/.test(amount) || amount === "0"} onClick={() => void prepare()}>{busy ? "Working" : "Prepare the terms"}</StaffButton></div>
      {message ? <StaffError>{message}</StaffError> : null}
      {intent ? <IntentFacts intentId={intent.intentId} state={intent.state} nextAction={intent.nextAction} termsHash={intent.termsHash} transaction={transaction} extra={readiness ? [["Readiness", `${plainCode(readiness.status)}. ${readiness.reason}`]] : []} /> : null}
      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </StaffCard>
  );
}
