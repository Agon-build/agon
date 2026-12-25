"use client";

import { useEffect, useRef, useState } from "react";
import { decodeEventLog } from "viem";

import { SelectField, TextField } from "@/components/agon/list/ListFields";
import { Arrow, R2Button, R2Line, R2Notice } from "@/components/r2/ui";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useArcWrite, WalletReconnectError } from "@/hooks/useArcWrite";
import { useAuth } from "@/hooks/useAuth";
import { agonJobEscrowAbi, agonUsdcAbi } from "@/lib/agon/abi";
import { getAgonHealth, getAgonJobEscrowTransaction, markAgonJobEscrowSubmitted, prepareAgonJobEscrowIntent, reconcileAgonJobEscrowIntent } from "@/lib/agon/client";
import { DELIVERY_FEE_BPS, DELIVERY_TIMES, deliveryGate, deliveryTime, feeLabel, jobTotals, neverSent } from "@/lib/agon/delivery-hire";
import { useMoney } from "@/hooks/useMoney";
import { unitFor } from "@/lib/agon/explore-r2";
import { loginHref } from "@/lib/agon/network";
import type { AgonHealth, AgonJobEscrowIntentView, AgonListing } from "@/lib/agon/types";
import { EXPLORER, USDC, confirmTx } from "@/lib/arc";

/// One try at paying for a job. It is kept until the job is paid or the terms change, so trying
/// again reuses the same reference and the contract refuses to take the money twice.
type Attempt = { key: string; expiresAt: string; intent?: AgonJobEscrowIntentView; approved?: boolean; hash?: `0x${string}`; jobId?: string; recorded?: boolean };
type Stage = "form" | "review" | "paying" | "unconfirmed" | "unsure" | "paid";

/// Hires an agent that is paid after it delivers (listings on the Escrow rail).
export function AgonJobEscrowPanel({ listing, name, price, eligible }: { listing: AgonListing; name: string; price: string | null; eligible: boolean }) {
  const { me, loading: authLoading } = useAuth();
  const { network, networkKey } = useAgonNetwork();
  const { writeContractAsync } = useArcWrite();
  const [health, setHealth] = useState<AgonHealth | null | undefined>(undefined);
  const [reads, setReads] = useState(0);
  const [amount, setAmount] = useState("");
  const [hours, setHours] = useState<number>(72);
  const [feeBps, setFeeBps] = useState(DELIVERY_FEE_BPS);
  const [stage, setStage] = useState<Stage>("form");
  const [step, setStep] = useState("");
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const { lines: addUp, exact, about } = useMoney();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let live = true;
    setHealth(undefined);
    getAgonHealth(networkKey).then((h) => { if (live) setHealth(h); }).catch(() => { if (live) setHealth(null); });
    return () => { live = false; };
  }, [networkKey, reads]);

  const shown = useRef<Stage>("form");
  useEffect(() => {
    if (shown.current === stage) return;
    shown.current = stage;
    heading.current?.focus();
  }, [stage]);

  const gate = deliveryGate(listing, eligible, health);
  if (gate.kind === "loading" || (gate.kind === "open" && authLoading)) return <p role="status" className="py-3 text-[15px] text-[color:var(--r2-muted)]">Checking if you can hire this agent</p>;
  if (gate.kind === "failed") return (
    <div className="grid gap-2">
      <R2Notice tone="error" title="This did not load" role="alert">We could not check if you can hire this agent.</R2Notice>
      <R2Button variant="secondary" onClick={() => setReads((n) => n + 1)}>Try again</R2Button>
    </div>
  );
  if (gate.kind === "closed") return <R2Notice tone="attention" title={gate.title}>{gate.body}</R2Notice>;
  if (!me) return <R2Button href={loginHref(networkKey, `/agents/${encodeURIComponent(listing.id)}`)}>Sign in to hire {name} <Arrow /></R2Button>;

  const unit = unitFor(network.key);
  const entered = price ?? amount;
  const totals = jobTotals(entered, feeBps);
  const badAmount = price === null && amount.trim() !== "" && !totals;

  // New terms are a new job, so they never reuse the last try.
  const change = (apply: () => void) => { attempt.current = null; setError(null); apply(); };

  async function finish(a: Attempt) {
    setStage("paying"); setStep("Confirming your payment"); setError(null);
    try {
      if (!a.jobId) {
        const receipt = await confirmTx(a.hash!);
        const id = createdJobId(receipt.logs, a.intent!.escrowContract);
        if (!id) throw new Error("no job in the receipt");
        a.jobId = id;
      }
      if (!a.recorded) { await markAgonJobEscrowSubmitted(a.intent!.intentId, { transactionHash: a.hash! }); a.recorded = true; }
      await reconcileAgonJobEscrowIntent(a.intent!.intentId, a.jobId);
      setStage("paid");
    } catch (failure) {
      if (!a.jobId && failure instanceof Error && /reverted/i.test(failure.message)) {
        attempt.current = null;
        setError("The payment was refused, so nothing was taken.");
        setStage("review");
      } else setStage("unconfirmed");
    }
  }

  async function pay() {
    if (!totals) return;
    const a = (attempt.current ??= { key: `market-job-${listing.listingId}-${crypto.randomUUID()}`, expiresAt: new Date(Date.now() + hours * 3_600_000).toISOString() });
    let sending = false;
    setStage("paying"); setStep("Preparing the job"); setError(null);
    try {
      a.intent ??= await prepareAgonJobEscrowIntent({ listingReference: listing.id, idempotencyKey: a.key, amountBaseUnits: totals.price.toString(), reviewHours: hours, expiresAt: a.expiresAt });
      if (a.intent.feeBps !== feeBps) {
        setFeeBps(a.intent.feeBps);
        setError("The Agon fee changed. Check the new total before you pay.");
        setStage("review");
        return;
      }
      const transaction = await getAgonJobEscrowTransaction(a.intent.intentId);
      if (!a.approved) {
        setStep("Step 1 of 2: allow the total");
        await confirmTx(await writeContractAsync({ address: USDC, abi: agonUsdcAbi, functionName: "approve", args: [transaction.to, totals.total] }));
        a.approved = true;
      }
      setStep("Step 2 of 2: pay for the job");
      sending = true;
      a.hash = await writeContractAsync({ address: transaction.to, abi: agonJobEscrowAbi, functionName: "createJob", args: transaction.args });
    } catch (failure) {
      if (sending && !neverSent(failure instanceof Error ? failure.message : "")) { setStage("unsure"); return; }
      setError(failure instanceof WalletReconnectError ? "Your wallet was disconnected. Connect it, then try again." : "The payment did not finish. Nothing was taken, so you can try again.");
      setStage("review");
      return;
    }
    await finish(a);
  }

  const split = addUp([totals?.priceText, totals?.feeText], totals?.totalText);
  const charge = exact("You pay exactly", totals?.totalText);
  const lines = totals ? (
    <dl>
      <R2Line label="Price" value={`${split.parts[0]} ${unit}`} />
      <R2Line label={feeLabel(feeBps)} value={`${split.parts[1]} ${unit}`} />
      <R2Line label="Time to deliver" value={deliveryTime(hours)} />
      <R2Line label="Your time to check it" value={deliveryTime(hours)} />
      <R2Line strong divider label="Total held" value={`${split.total} ${unit}`} />
    </dl>
  ) : null;
  const title = { form: "Set up the job", review: "Review payment", paying: "Paying", unconfirmed: "Payment not confirmed yet", unsure: "Payment not confirmed", paid: "Job paid" }[stage];
  const done = attempt.current;

  return (
    <section aria-labelledby="delivery-heading" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <h2 id="delivery-heading" ref={heading} tabIndex={-1} className="scroll-mt-[88px] text-[22px] font-semibold leading-[30px] text-ink focus:outline-none">{title}</h2>
      {error ? <R2Notice tone="error" title="Not paid" role="alert">{error}</R2Notice> : null}

      {stage === "form" ? (
        <form className="grid grid-cols-[minmax(0,1fr)] gap-4" onSubmit={(e) => { e.preventDefault(); if (totals) setStage("review"); }}>
          {price === null ? <TextField label={`Price in US dollars, ${unit}`} hint={about(amount) ?? undefined} inputMode="decimal" autoComplete="off" placeholder="10.00" value={amount} onChange={(e) => change(() => setAmount(e.target.value))} error={badAmount ? "Enter an amount above 0, like 10.50." : undefined} /> : null}
          <SelectField label="Time to deliver" value={hours} onChange={(e) => change(() => setHours(Number(e.target.value)))}>
            {DELIVERY_TIMES.map((t) => <option key={t.hours} value={t.hours}>{t.label}</option>)}
          </SelectField>
          {totals ? <dl><R2Line strong label="Total held" value={`${split.total} ${unit}`} /></dl> : null}
          <R2Button type="submit" disabled={!totals}>Review payment <Arrow /></R2Button>
        </form>
      ) : null}

      {stage === "review" && totals ? (
        <>
          {lines}
          {charge ? <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{charge}</p> : null}
          <div className="grid gap-2">
            <R2Button onClick={() => void pay()}>Pay {split.total} {unit}</R2Button>
            <R2Button variant="text" onClick={() => { setError(null); setStage("form"); }}>Change the job</R2Button>
          </div>
        </>
      ) : null}

      {stage === "paying" ? <R2Notice tone="waiting" title={step} role="status">Keep this page open.</R2Notice> : null}

      {stage === "unconfirmed" && done ? (
        <>
          <R2Notice tone="attention" title="Do not pay again" role="alert">Your payment was sent, but we could not confirm it yet.</R2Notice>
          <R2Button onClick={() => void finish(done)}>Check again</R2Button>
        </>
      ) : null}

      {stage === "unsure" ? (
        <>
          <R2Notice tone="attention" title="Do not pay again" role="alert">We could not tell if your payment went through. Ask us and we will check.</R2Notice>
          <R2Button href="/support">Get help <Arrow /></R2Button>
        </>
      ) : null}

      {stage === "paid" && done && totals ? (
        <>
          <R2Notice tone="ok" title={`${split.total} ${unit} is held`} role="status">{name} has {deliveryTime(hours)} to deliver.</R2Notice>
          <dl><R2Line label="Job number" value={done.jobId} /></dl>
        </>
      ) : null}

      {(stage === "unconfirmed" || stage === "paid") && done?.hash ? <a href={`${EXPLORER}/tx/${done.hash}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[color:var(--r2-action)] hover:underline">Technical details ↗</a> : null}
    </section>
  );
}

function createdJobId(logs: readonly { address: `0x${string}`; data: `0x${string}`; topics: readonly `0x${string}`[] }[], contract: `0x${string}`): string | null {
  for (const log of logs) {
    if (log.address.toLowerCase() !== contract.toLowerCase() || !log.topics[0]) continue;
    try {
      const decoded = decodeEventLog({ abi: agonJobEscrowAbi, data: log.data, topics: [...log.topics] as [`0x${string}`, ...`0x${string}`[]] });
      if (decoded.eventName === "JobCreated" && "jobId" in decoded.args) return decoded.args.jobId.toString();
    } catch {
      // Other events in the receipt are expected.
    }
  }
  return null;
}
