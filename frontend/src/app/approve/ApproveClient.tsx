"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

import { LoginButton } from "@/components/pengu/LoginButton";
import { Arrow, R2Button, R2Line, R2Notice, R2Page } from "@/components/r2/ui";
import { RunView } from "@/components/stage/RunView";
import { StageShell } from "@/components/stage/StageShell";
import { useLiveJob } from "@/components/stage/useLiveJob";
import { useAuth } from "@/hooks/useAuth";
import { useMoney } from "@/hooks/useMoney";
import { AGON_PREVIEW_MODE } from "@/lib/agon/client";
import { approvalAmount, approvalMoney } from "@/lib/agon/currency";
import { approvalRows } from "@/lib/agon/plain-money";
import { approvalExpiry, approvalHome } from "@/lib/agon/sign-in-copy";
import { approve, getApproval, StageApiError } from "@/lib/agon/stage";
import { APPROVE_TELEGRAM_NOTE, approvalDoneText, approvalFailureText } from "@/lib/agon/stage-copy";
import type { ApprovalResult, ApprovalView } from "@/lib/agon/stage-types";

/// Codes after which pressing Approve again can never work.
const SPENT = new Set(["used", "expired", "not_found", "unknown"]);

/// R2 key approval (frames 41:5957 dark, 38:4691 light). The frame is the moment before the link is
/// opened; this is the page the link opens, so it also carries the facts and the Approve button.
export function ApproveClient() {
  const token = useSearchParams()?.get("t") ?? "";
  const { me } = useAuth();
  const { rate, exact } = useMoney();
  const [view, setView] = useState<ApprovalView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ApprovalResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const watchJob = view?.action === "over_limit_hire" && (busy || result?.ok) ? view.jobId : null;
  const { live } = useLiveJob(watchJob, { active: busy });

  useEffect(() => {
    if (!token) { setLoadError("not_found"); return; }
    getApproval(token).then((r) => setView(r.approval)).catch((e) => setLoadError(e instanceof StageApiError ? e.code : "network_unavailable"));
  }, [token]);

  async function onApprove() {
    setBusy(true);
    setError(null);
    try {
      const out = await approve(token);
      setResult(out);
      if (!out.ok) setError(out.code ?? "request_failed");
    } catch (e) {
      setError(e instanceof StageApiError ? e.code : "network_unavailable");
    } finally {
      setBusy(false);
    }
  }

  const home = approvalHome(view?.action ?? null);
  const back = { href: home.href, label: home.label.replace("Go to", "Back to") };

  if (!view) {
    return (
      <StageShell network={null}>
        <R2Page title={loadError ? "Link not usable" : "Approve this request"} back={back}>
          {loadError ? (
            <>
              <R2Notice tone="attention" role="alert" title="Nothing was approved">{approvalFailureText(loadError)}</R2Notice>
              <div className="mt-6"><R2Button href={home.href}>{home.label} <Arrow /></R2Button></div>
            </>
          ) : <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading the approval.</p>}
        </R2Page>
      </StageShell>
    );
  }

  const done = result?.ok === true;
  const starter = me?.walletKind === "circle" ? me.address : null;
  const charge = exact(done ? "You approved exactly" : "You approve exactly", approvalAmount(view.rows));
  const spent = error !== null && SPENT.has(error);
  const hireFailed = live?.phase === "failed" || live?.phase === "refunded";

  return (
    <StageShell network={view.network}>
      <R2Page title={view.title} subtitle={view.owner === "telegram" ? "Asked for in Telegram" : "Asked for in the app"} back={back} tag={view.testnet ? "Test money" : "Real money"}>
        {done ? (
          <R2Notice tone={hireFailed ? "attention" : "ok"} role="status" title={hireFailed ? "Hire not finished" : "Approved"}>
            {approvalDoneText(view.action, live?.phase)}
            {result?.transferId ? <span className="mt-1 block break-all text-[13px] leading-[18px]">Transfer {result.transferId}</span> : null}
          </R2Notice>
        ) : (
          <R2Notice tone="waiting" title="Check before you approve">{approvalExpiry(view.action, view.expiresAt)}</R2Notice>
        )}
        <dl className="mt-6">
          {approvalRows(approvalMoney(view.rows, rate), view.action, view.testnet, starter).map((row) => (
            <R2Line key={row.label} strong={row.label === "Total"} divider={row.label === "Total"} label={row.label}
              value={<span className={`block max-w-[30ch] ${row.label === "To" ? "break-all" : "break-words"}`}>{row.value}</span>} />
          ))}
          {me ? <R2Line label="Signed in as" value={`${me.address.slice(0, 6)}…${me.address.slice(-4)}`} /> : null}
        </dl>
        {charge ? <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{charge}</p> : null}
        {!view.testnet && view.action !== "unfreeze" ? <p className="mt-3 text-[15px] leading-[22px] text-ink">This moves real money.</p> : null}
        {view.owner === "telegram" && !done ? <p className="mt-3 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{APPROVE_TELEGRAM_NOTE}</p> : null}
        {error ? <div className="mt-5"><R2Notice tone="error" role="alert" title="Not approved">{approvalFailureText(error)}</R2Notice></div> : null}

        <div className="mt-6 grid gap-2">
          {done ? (result?.jobId ? <R2Button href={`/r/${result.jobId}`}>Open the receipt <Arrow /></R2Button> : null)
            : spent ? null
              : !me && !AGON_PREVIEW_MODE ? <div className="flex flex-wrap items-center gap-3"><LoginButton variant="r2" /><span className="text-[15px] text-[color:var(--r2-muted)]">Sign in to approve.</span></div>
                : <R2Button busy={busy} onClick={() => void onApprove()}>{busy ? "Approving" : <>Approve <Arrow /></>}</R2Button>}
          {busy ? null : <R2Button variant="text" href={home.href}>{home.label}</R2Button>}
        </div>
        {live ? <div className="mt-8 min-w-0"><RunView live={live} /></div> : null}
      </R2Page>
    </StageShell>
  );
}
