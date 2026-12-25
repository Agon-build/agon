"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";

import { FoldedFan } from "@/components/r2/HomeChoices";
import { Arrow, R2Button, R2Figure, R2Line, R2Notice, R2Page } from "@/components/r2/ui";
import { AddFunds } from "@/components/stage/AddFunds";
import { useAuth } from "@/hooks/useAuth";
import { canAfford, topUpAmount } from "@/lib/agon/hire-panel";
import { confirmRequest, createQuote, getOffer, type ModelOffer, type ModelRequestView } from "@/lib/agon/model-api";
import { quoteExpired, refusalLine, stepFrom, textProblem, troubleLine, type Step } from "@/lib/agon/model-view";
import { reviewEnter } from "@/lib/agon/motion";
import { useMoney } from "@/hooks/useMoney";
import { plainMoney } from "@/lib/agon/plain-money";
import { acceptTerms, getTerms, getWallet, StageApiError, type WalletTerms } from "@/lib/agon/stage";
import type { StageWallet } from "@/lib/agon/stage-types";
import { ReplyView } from "./ReplyView";

const TAG = "Test money";
const LENGTH: Record<number, string> = { 150: "Short", 300: "Medium", 600: "Long" };
const codeOf = (e: unknown) => (e instanceof StageApiError ? e.code : "request_failed");

/// Ask a model once (R2 group 4). The step is in the address so the browser's Back works; the
/// text and the price stay in this page's memory and are cleared when the account changes.
export function ModelsClient() {
  const params = useSearchParams();
  const { me, loading } = useAuth();
  const { show, lines, exact } = useMoney();
  const reduced = Boolean(useReducedMotion());
  const [offer, setOffer] = useState<ModelOffer | "loading" | "error" | "closed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState("");
  const [replyLimit, setReplyLimit] = useState(300);
  const [quote, setQuote] = useState<ModelRequestView | null>(null);
  const [started, setStarted] = useState<ModelRequestView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [wallet, setWallet] = useState<StageWallet | null>(null);
  const sending = useRef(false);
  const draft = useRef(0); // goes up on every edit, so a price for older text is dropped
  const page = useRef<HTMLDivElement>(null);

  const requestId = params?.get("request") ?? null;
  const step = stepFrom(params?.get("step"), quote !== null);

  const go = useCallback((next: Step, replace = false) => {
    const url = next === "offer" ? "/models" : `/models?step=${next}`;
    if (replace) window.history.replaceState(null, "", url); else window.history.pushState(null, "", url);
  }, []);
  const openRequest = useCallback((id: string) => { window.history.replaceState(null, "", `/models?request=${encodeURIComponent(id)}`); }, []);

  useEffect(() => {
    let live = true;
    setOffer("loading");
    getOffer().then((o) => { if (live) setOffer(o.available ? o : "closed"); })
      .catch((e) => { if (live) setOffer(e instanceof StageApiError && e.status === 404 ? "closed" : "error"); });
    return () => { live = false; };
  }, [attempt]);

  // One account's text and price never reach another.
  const account = useRef<string | null>(null);
  useEffect(() => {
    if (loading) return;
    const now = me?.address.toLowerCase() ?? null;
    if (account.current && account.current !== now) { setText(""); setQuote(null); draft.current++; setStarted(null); setWallet(null); setNotice(null); }
    account.current = now;
  }, [me, loading]);

  useEffect(() => {
    if (!quote) { setStale(false); return; }
    const left = Date.parse(quote.expiresAt) - Date.now();
    setStale(quoteExpired(quote, Date.now()));
    const t = window.setTimeout(() => setStale(true), Math.max(0, left));
    return () => window.clearTimeout(t);
  }, [quote]);

  const readWallet = useCallback(() => { getWallet().then(setWallet).catch(() => {}); }, []);
  useEffect(() => { if (me && (step === "review" || step === "funds")) readWallet(); }, [me, step, readWallet]);

  // Each step moves focus to its heading, so keyboard and screen reader users follow.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    page.current?.querySelector("h1")?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step, requestId]);

  const change = (next: { text?: string; replyLimit?: number }) => {
    if (next.text !== undefined) setText(next.text);
    if (next.replyLimit !== undefined) setReplyLimit(next.replyLimit);
    draft.current++;
    setQuote(null); setProblem(null); setNotice(null);
  };

  async function getPrice() {
    if (typeof offer === "string" || sending.current) return;
    const wrong = textProblem(text);
    if (wrong) { setProblem(wrong); document.getElementById("model-request")?.focus(); return; }
    const replace = step !== "write";
    sending.current = true; setBusy(true); setNotice(null);
    const asked = draft.current;
    try {
      const r = await createQuote({ model: offer.model, text, replyLimit });
      if (asked !== draft.current) return;
      if (r.ok) { setQuote(r.request); go("review", replace); }
      else if (r.code === "terms_required") go("terms", replace);
      else { setNotice(refusalLine(r.code)); go("write", true); }
    } catch (e) {
      if (asked === draft.current) { setNotice(troubleLine(codeOf(e))); go("write", true); }
    } finally { sending.current = false; setBusy(false); }
  }

  async function run() {
    if (!quote || sending.current) return;
    if (quoteExpired(quote, Date.now())) { setStale(true); return; }
    sending.current = true; setBusy(true); setNotice(null);
    try {
      const r = await confirmRequest(quote.id);
      if (r.ok) { setStarted(r.request); setQuote(null); openRequest(r.request.id); }
      else if (r.code === "low_balance") go("funds", true);
      else if (r.code === "terms_required") go("terms", true);
      else if (r.code === "expired") setStale(true);
      else setNotice(refusalLine(r.code));
    } catch (e) {
      const code = codeOf(e);
      if (code === "unauthorized") setNotice(troubleLine(code));
      else if (code === "not_found") setStale(true);
      // No answer means unknown, not "not charged": the request's own page reads what happened.
      else openRequest(quote.id);
    } finally { sending.current = false; setBusy(false); }
  }

  if (requestId) {
    return (
      <div ref={page}>
        <ReplyView key={`${requestId}:${me?.address ?? ""}`} id={requestId} seed={started?.id === requestId ? started : null} signedIn={me !== null} checking={loading}
          onNew={() => { change({}); go("write"); }} onReview={quote?.id === requestId ? () => go("review", true) : null} />
      </div>
    );
  }

  if (typeof offer === "string") {
    return (
      <R2Page title="AI models" subtitle="Ask a model directly, with the price shown first." back={{ href: "/", label: "Back to Home" }}>
        {offer === "loading" ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading models.</p> : (
          <>
            {offer === "closed"
              ? <R2Notice tone="waiting" title="Not available yet">You can&apos;t run a model on Agon yet. Hiring an agent works today.</R2Notice>
              : <R2Notice tone="error" title="Models did not load" role="alert">Agon can&apos;t read the price right now. Nothing was charged.</R2Notice>}
            <div className="mt-8 grid gap-2">
              {offer === "error" ? <R2Button onClick={() => setAttempt((n) => n + 1)}>Try again</R2Button> : <R2Button href="/">Hire an agent</R2Button>}
              <R2Button variant="text" href="/agents">Explore agents</R2Button>
            </div>
          </>
        )}
      </R2Page>
    );
  }

  const model = <>{offer.name} · {offer.provider}</>;
  const body = (() => {
    switch (step) {
      case "offer": return (
        <R2Page title="AI models" subtitle="Ask once. See the most it can cost first." tag={TAG} back={{ href: "/", label: "Back to Home" }}>
          <div className="flex items-center gap-4 rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-5">
            <div className="min-w-0 flex-1">
              <h2 className="text-[22px] font-semibold leading-[28px] text-ink">{offer.name}</h2>
              <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Text · from {offer.provider}</p>
              <p className="mt-4 text-[15px] leading-[22px] text-ink">Questions, rewriting, summaries and short drafts.</p>
            </div>
            <FoldedFan className="hidden h-20 w-24 shrink-0 sm:block" />
          </div>
          <dl className="mt-5">
            <R2Line label="Agon fee per reply" value={`${show(offer.fee)} test money`} />
            <R2Line label="Your text, per million tokens" value={show(offer.inputPerM)} />
            <R2Line label="The reply, per million tokens" value={show(offer.outputPerM)} />
          </dl>
          <p className="mt-2 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Tokens are pieces of text. A short word is about one.</p>
          <div className="mt-8 grid gap-2">
            <R2Button onClick={() => go("write")}>Write a request <Arrow /></R2Button>
            {me ? <R2Button variant="text" href="/work">Your replies</R2Button> : null}
          </div>
        </R2Page>
      );
      case "write": return (
        <R2Page title="Write a request" subtitle={model} tag={TAG} back={{ onClick: () => go("offer"), label: "Back to models" }}>
          <form onSubmit={(e) => { e.preventDefault(); void getPrice(); }}>
            {notice ? <div className="mb-4"><R2Notice tone="attention" title="No price yet" role="alert">{notice}</R2Notice></div> : null}
            <p className="text-pretty text-[15px] leading-[22px] text-ink">{offer.provider} receives your text to price and answer it.</p>
            <details className="mb-4">
              <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-[12px] text-[15px] font-medium text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">Data terms</summary>
              <p className="text-[15px] leading-[22px] text-[color:var(--r2-muted)]">Anthropic says it deletes API text within 30 days, with some exceptions, and doesn&apos;t train on it. Region: {offer.region}.</p>
            </details>
            <label htmlFor="model-request" className={`block rounded-[20px] border p-4 focus-within:ring-2 focus-within:ring-[color:var(--r2-action)] ${problem ? "border-[color:var(--r2-error)]" : "border-[color:var(--r2-stroke)]"}`}>
              <span className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Your request</span>
              <textarea id="model-request" dir="auto" value={text} onChange={(e) => change({ text: e.target.value })} rows={6} placeholder="Rewrite this in a friendly tone…"
                aria-invalid={problem ? true : undefined} aria-describedby={problem ? "model-request-problem" : undefined}
                className="mt-2 block w-full resize-y bg-transparent text-[17px] leading-[24px] text-ink placeholder:text-[color:var(--r2-muted)] focus:outline-none" />
            </label>
            {problem ? <p id="model-request-problem" role="alert" className="mt-2 text-[15px] text-[color:var(--r2-error)]">{problem}</p> : null}
            <fieldset className="mt-6">
              <legend className="text-[15px] text-[color:var(--r2-muted)]">Longest reply</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {offer.replyLimits.map((n) => (
                  <label key={n} className={`r2-press relative flex min-h-[60px] cursor-pointer flex-col items-center justify-center rounded-[14px] border text-center focus-within:ring-2 focus-within:ring-[color:var(--r2-action)] ${replyLimit === n ? "border-[color:var(--r2-action)] bg-[color:var(--r2-accent-surface)]" : "border-[color:var(--r2-stroke)]"}`}>
                    <input type="radio" name="reply-limit" value={n} checked={replyLimit === n} onChange={() => change({ replyLimit: n })} className="sr-only" />
                    <span className="text-[15px] font-semibold text-ink">{LENGTH[n] ?? "Reply"}</span>
                    <span className="r2-num text-[13px] text-[color:var(--r2-muted)]">{n} tokens</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="mt-3 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">The reply stops at this length.</p>
            <div className="mt-8"><R2Button type="submit" busy={busy}>{busy ? "Getting the price" : <>See the price <Arrow /></>}</R2Button></div>
          </form>
        </R2Page>
      );
      case "terms": return <TermsStep onAgreed={() => void getPrice()} onBack={() => go("write", true)} busy={busy} />;
      case "review": {
        const q = quote!;
        const split = lines([q.lines.input, q.lines.reply, q.lines.fee], q.maximum);
        const charge = exact("You pay at most", q.maximum);
        return (
          <R2Page title={stale ? "Price expired" : "Review one reply"} subtitle={model} tag={TAG} back={{ onClick: () => go("write", true), label: "Back to your request" }}>
            <motion.div {...reviewEnter(reduced)}>
              <div className="rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-5">
                <p className="text-[15px] text-[color:var(--r2-evidence)]">The most it can cost</p>
                <R2Figure value={split.total} unit="test money" size={40} className="mt-2" unitClass="text-[15px] text-[color:var(--r2-evidence)]" />
              </div>
              <dl className="mt-4">
                <R2Line label="Your text" value={split.parts[0]} />
                <R2Line label={`Reply, up to ${q.replyLimit} tokens`} value={split.parts[1]} />
                <R2Line label="Agon fee" value={split.parts[2]} />
                {wallet?.balance ? <R2Line divider label="In your agent wallet" value={`${show(wallet.balance)} test money`} /> : null}
              </dl>
              {charge ? <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{charge}</p> : null}
              <details>
                <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-[12px] text-[15px] font-medium text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">Read your request</summary>
                <p dir="auto" className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-[16px] bg-[color:var(--r2-soft)] p-4 text-[15px] leading-[22px] text-ink">{text}</p>
              </details>
              {stale ? <div className="mt-4"><R2Notice tone="attention" title="This price has expired" role="alert">Nothing was charged.</R2Notice></div>
                : <p className="mt-4 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">You pay for what the reply uses. No reply, no charge. Price valid until {new Date(q.expiresAt).toISOString().slice(11, 16)} UTC.</p>}
              {notice ? <div className="mt-4"><R2Notice tone="attention" title="It didn't run" role="alert">{notice}</R2Notice></div> : null}
              <div className="mt-8 grid gap-2">
                {stale ? <R2Button onClick={() => void getPrice()} busy={busy}>Get a new price <Arrow /></R2Button>
                  : <R2Button onClick={() => void run()} busy={busy}>{busy ? "Starting" : <>Run once, up to {split.total} <Arrow /></>}</R2Button>}
                <R2Button variant="text" onClick={() => go("write", true)} disabled={busy}>Change your request</R2Button>
              </div>
            </motion.div>
          </R2Page>
        );
      }
      case "funds": {
        const need = quote!.maximum;
        const enough = canAfford(need, wallet?.balance ?? null);
        return (
          <R2Page title={enough ? "Your money arrived" : "Balance too low"} subtitle="Your request is kept." tag={TAG} back={{ onClick: () => go("review", true), label: "Back to the price" }}>
            <R2Notice tone={enough ? "ok" : "attention"} title={enough ? "You have enough" : `This can cost up to ${show(need)} test money`} role="status">
              {wallet?.balance ? `In your agent wallet: ${show(wallet.balance)} test money. ` : ""}Nothing was charged.
            </R2Notice>
            {wallet && !enough ? <div className="mt-5"><AddFunds key={need} wallet={wallet} onDone={readWallet} suggested={topUpAmount(need, wallet.balance)} /></div> : null}
            <div className="mt-8 grid gap-2">
              {enough ? <R2Button onClick={() => go("review", true)}>Back to the price <Arrow /></R2Button> : null}
              {!enough ? <R2Button variant="text" onClick={readWallet}>Check again</R2Button> : null}
              {!enough ? <R2Button variant="text" href="/account#funds">See funding options</R2Button> : null}
            </div>
          </R2Page>
        );
      }
    }
  })();
  return <div ref={page}>{body}</div>;
}

/// Shown once, before Agon makes the wallet it holds for this account.
function TermsStep({ onAgreed, onBack, busy }: { onAgreed: () => void; onBack: () => void; busy: boolean }) {
  const [terms, setTerms] = useState<WalletTerms | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { setError(null); getTerms().then(setTerms).catch(() => setError("The terms didn't load.")); }, []);
  useEffect(load, [load]);
  async function agree() {
    if (!terms || saving) return;
    setSaving(true); setError(null);
    try { await acceptTerms(terms.version); onAgreed(); } catch { setError("That didn't save. Try again."); } finally { setSaving(false); }
  }
  return (
    <R2Page title="Your agent wallet" subtitle="Agree once. The price comes next." tag={TAG} back={{ onClick: onBack, label: "Back to your request" }}>
      {terms ? <ul className="list-disc space-y-2 pl-5 text-[15px] leading-[22px] text-ink">{terms.lines.map((l) => <li key={l}>{plainMoney(l, "test")}</li>)}</ul>
        : error ? null : <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading the terms.</p>}
      {error ? <div className="mt-4"><R2Notice tone="error" title="Try again" role="alert">{error}</R2Notice></div> : null}
      <div className="mt-8 grid gap-2">
        {terms ? <R2Button onClick={() => void agree()} busy={saving || busy}>{saving || busy ? "Saving" : "I agree"}</R2Button> : error ? <R2Button onClick={load}>Load again</R2Button> : null}
        <R2Button variant="text" onClick={onBack} disabled={saving || busy}>Cancel</R2Button>
      </div>
    </R2Page>
  );
}
