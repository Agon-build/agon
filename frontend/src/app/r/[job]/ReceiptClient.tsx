"use client";
import { useState } from "react";
import { useParams, useSearchParams } from "next/navigation";

import { Arrow, R2Button, R2Figure, R2Line, R2Notice, R2Page, R2Row, R2Section } from "@/components/r2/ui";
import { PaymentList } from "@/components/stage/PaymentList";
import { RatePanel } from "@/components/stage/RatePanel";
import { RunView } from "@/components/stage/RunView";
import { StageShell } from "@/components/stage/StageShell";
import { useLiveJob } from "@/components/stage/useLiveJob";
import { useMoney } from "@/hooks/useMoney";
import { unitFor } from "@/lib/agon/explore-r2";
import { starsFromLink } from "@/lib/agon/job-rating-view";
import { receiptMoney, receiptWhen } from "@/lib/agon/receipt-r2";
import { flattenPayments, shortHash } from "@/lib/agon/stage-view";

/// R2 key "receipt" (frames 41:2231 dark, 38:818 light). Emails and chat messages link here for the
/// answer too, so the answer and the rating follow the receipt on the same page.
export function ReceiptClient() {
  const params = useParams<{ job: string }>();
  const jobId = typeof params?.job === "string" ? params.job : null;
  const linkStars = starsFromLink(useSearchParams()?.get("rate") ?? null);
  const { live, error } = useLiveJob(jobId, { active: false, intervalMs: 1500 });
  const [copied, setCopied] = useState(false);
  const { show, lines, exact } = useMoney();
  const missing = error === "job_not_found" || error === "not_found";

  if (!live) {
    return (
      <StageShell network={null}>
        <R2Page title={!error ? "Payment receipt" : missing ? "No receipt here" : "Receipt unavailable"} back={{ href: "/work", label: "Back to My work" }}>
          {!error ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading the receipt.</p> : (
            <>
              <R2Notice tone={missing ? "attention" : "error"} role="alert" title={missing ? "No job with this id" : "Agon could not be reached"}>
                {missing ? "Check the link. Every paid job keeps its receipt." : "This page tries again on its own."}
              </R2Notice>
              <div className="mt-6"><R2Button href="/work">Go to My work <Arrow /></R2Button></div>
            </>
          )}
        </R2Page>
      </StageShell>
    );
  }

  const unit = unitFor(live.network);
  const money = receiptMoney(live.receipt);
  const answered = live.phase === "answered";
  const unpaid = money?.state === "Not paid";
  const split = lines([money?.price, money?.fee ?? "0"], money?.total);
  const charge = money && !unpaid ? exact(money.state === "Confirming" ? "You pay exactly" : "You paid exactly", money.total) : null;

  return (
    <StageShell network={live.network} preview={live.preview}>
      <R2Page title="Payment receipt" subtitle={receiptWhen(live)} back={{ href: `/?job=${encodeURIComponent(live.jobId)}`, label: "Back to the job" }} tag={unit === "real money" ? "Real money" : "Test money"}>
        {money ? (
          <R2Figure value={unpaid ? show("0") : split.total} unit={unit} size={54} className="border-b border-[color:var(--r2-edge)] pb-6 tracking-[-0.045em]" unitClass="text-[16px] font-medium tracking-normal text-[color:var(--r2-muted)]" />
        ) : null}
        <dl className="mt-5">
          <R2Line label="Service" value={<span className="block max-w-[26ch] break-words">{live.question ?? "Agent job"}</span>} />
          {money ? <R2Line label={live.receipt?.label ?? "Agent"} value={split.parts[0]} /> : null}
          {money?.fee ? <R2Line label="Agon fee" value={split.parts[1]} /> : null}
          {money ? (
            <div className="flex items-baseline justify-between gap-4 pb-2.5 pt-5 text-[19px] font-bold leading-[26px] text-ink">
              <dt>{unpaid ? "Total paid" : "Total"}</dt>
              <dd className="r2-num text-right">{unpaid ? show("0") : split.total}</dd>
            </div>
          ) : null}
          {money?.refund ? <R2Line label={money.state === "Refunded" ? "Refunded to you" : "Refund pending"} value={show(money.refund)} /> : null}
        </dl>
        {charge ? <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{charge}</p> : null}
        {money?.feeOwed ? <p className="mt-2 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">The Agon fee has not left your wallet yet.</p> : null}

        <div className="mt-6">
          <R2Row href={`/support?topic=payment&ref=${encodeURIComponent(live.jobId)}`} icon={<BookIcon />} title="Get help" detail="Your job number is added for you" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <span className="text-[13px] text-[color:var(--r2-muted)]">Job <span className="r2-num break-all">{shortHash(live.jobId)}</span></span>
          <button type="button" className="min-h-11 rounded-[12px] px-3 text-[15px] font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)]"
            onClick={() => { void navigator.clipboard?.writeText(live.jobId).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}>
            <span aria-live="polite">{copied ? "Copied" : "Copy job number"}</span>
          </button>
        </div>
        <div className="mt-6 grid gap-2">
          <R2Button href={answered ? "#answer" : `/?job=${encodeURIComponent(live.jobId)}`}>{answered ? "Open answer" : "Open job"} <Arrow /></R2Button>
          <R2Button variant="text" href="/work">My work</R2Button>
        </div>

        <R2Section id="payments-heading" title="Payments">
          <PaymentList rows={flattenPayments(live.receipt)} unit={unit} empty={unpaid ? "No payment was made." : "No payments yet."} />
        </R2Section>
        <div id="answer" className="mt-8 scroll-mt-24">
          <h2 className="text-[22px] font-semibold leading-[30px] text-ink">{answered ? "Answer" : "Job"}</h2>
          <div className="mt-4"><RunView live={live} receipt /></div>
        </div>
        {answered && !live.preview ? <RatePanel jobId={live.jobId} agent={live.receipt?.label ?? null} initialStars={linkStars} /> : null}
      </R2Page>
    </StageShell>
  );
}

function BookIcon() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Zm0 0v13" /></svg>;
}
