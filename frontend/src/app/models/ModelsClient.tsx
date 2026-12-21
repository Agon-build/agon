"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

import { LoginButton } from "@/components/pengu/LoginButton";
import { Arrow, R2Button, R2Line, R2Notice, R2Page, R2Row, R2Section } from "@/components/r2/ui";
import { FoldedFan } from "@/components/r2/HomeChoices";
import { useAuth } from "@/hooks/useAuth";
import { R2_MOTION, reviewEnter } from "@/lib/agon/motion";
import {
  checkQuote, EXAMPLE_BALANCE, EXAMPLE_INPUT_TOKENS, EXAMPLE_PARTIAL, EXAMPLE_PROMPT, EXAMPLE_REPLY, FEE_PER_REPLY, formatCredits,
  MODEL_FIXTURES, parseModelState, quoteFor, ratePer1k, reconcile, REPLY_LIMITS,
  type ModelQuote, type ModelState, type ProviderOffer, type UsageReceipt,
} from "@/lib/agon/model-preview";

const TAG = <>Example · Test credits</>;
const model = MODEL_FIXTURES[0]!;

/// Use a model (R2 group 4) as an isolated preview. Every name, rate and policy is a
/// fixture. Nothing here calls a provider or moves money; "Run once" plays back a
/// canned reply. The real flow needs the backend contract in MODEL_CONTRACT_GAPS.
export function ModelsClient() {
  const params = useSearchParams();
  const { me } = useAuth();
  const reduced = Boolean(useReducedMotion());
  const [state, setState] = useState<ModelState>(() => parseModelState(params?.get("state")));
  const [offerId, setOfferId] = useState<string>(params?.get("provider") === "lake" ? "lake" : "north");
  const [text, setText] = useState(EXAMPLE_PROMPT);
  const [replyLimit, setReplyLimit] = useState<number>(300);
  const [quote, setQuote] = useState<ModelQuote | null>(null);
  const [receipt, setReceipt] = useState<UsageReceipt | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const ran = useRef<string | null>(null);
  const heading = useRef<HTMLDivElement>(null);
  const offer = model.offers.find((o) => o.id === offerId)!;
  const balance = EXAMPLE_BALANCE;

  // Register states that need a quote or receipt get one built from the fixtures.
  useEffect(() => {
    const now = Date.now();
    if (["quote", "running", "answer", "usage", "interrupted", "partial", "limit"].includes(state) && !quote) setQuote(quoteFor(model, offer, text, EXAMPLE_INPUT_TOKENS, replyLimit, now));
    if (state === "stale" && !quote) setQuote({ ...quoteFor(model, offer, text, EXAMPLE_INPUT_TOKENS, replyLimit, now - 11 * 60_000) });
    if ((state === "usage" || state === "answer") && !receipt) setReceipt(reconcile(quoteFor(model, offer, text, EXAMPLE_INPUT_TOKENS, replyLimit, now), 120, "complete", offer));
    if (state === "partial" && !receipt) setReceipt(reconcile(quoteFor(model, offer, text, EXAMPLE_INPUT_TOKENS, replyLimit, now), 40, "partial", offer));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Move focus to the new heading on each step so keyboard and screen reader users follow.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    // The old step fades out first (AnimatePresence "wait"), so look for the new heading after it.
    const t = window.setTimeout(() => heading.current?.querySelector("h1")?.focus(), reduced ? 0 : 200);
    return () => window.clearTimeout(t);
  }, [state, reduced]);

  function go(next: ModelState) { setNotice(null); setState(next); }

  function reviewCost() {
    if (!me) { go("authmodel"); return; } // the draft stays in this page's memory, never the URL
    const q = quoteFor(model, offer, text, EXAMPLE_INPUT_TOKENS, replyLimit, Date.now());
    setQuote(q);
    setReceipt(null);
    go(q.maximum > balance ? "limit" : "quote");
  }

  function runOnce() {
    if (!quote) return;
    const check = checkQuote(quote, { text, providerId: offer.id, replyLimit, modelVersion: offer.modelVersion }, balance, Date.now());
    if (check === "expired") { go("stale"); return; }
    if (check === "over_balance") { go("limit"); return; }
    if (check === "changed") { setQuote(null); go("compose"); setNotice("Your request changed, so the price needs reviewing again."); return; }
    if (ran.current === quote.quoteId) return; // a second tap never runs it twice
    ran.current = quote.quoteId;
    go("running");
    window.setTimeout(() => { setReceipt(reconcile(quote, 120, "complete", offer)); setState("answer"); }, 1400);
  }

  const view = useMemo(() => reviewEnter(reduced), [reduced]);
  const body = (() => {
    switch (state) {
      case "models": return (
        <R2Page title="AI models" subtitle="Choose a model, then compare providers." tag={TAG} back={{ href: "/", label: "Back to Home" }}>
          <PreviewNote />
          <button type="button" onClick={() => go("providers")} className="r2-press mt-6 flex w-full items-center gap-4 rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
            <span className="min-w-0 flex-1">
              <span className="block text-[22px] font-semibold leading-[28px] text-ink">{model.name}</span>
              <span className="block text-[13px] text-[color:var(--r2-muted)]">{model.kind} · {model.offers.length} providers</span>
              <span className="mt-4 block text-[15px] text-ink">{model.purpose}</span>
              <span className="mt-3 inline-flex items-center gap-2 text-[15px] font-semibold text-[color:var(--r2-evidence)]">Compare providers <Arrow /></span>
            </span>
            <FoldedFan className="hidden h-20 w-24 shrink-0 sm:block" />
          </button>
          <div className="mt-4">
            {MODEL_FIXTURES.slice(1).map((m) => <R2Row key={m.id} icon={<LayersIcon />} title={m.name} detail={`${m.purpose} · Unavailable`} />)}
          </div>
          <R2Section title="Recently used" id="recent-models">
            <R2Row onClick={() => go("usage")} tone="ok" icon={<ReceiptIcon />} title="Bakery description" detail="Open reply and receipt" />
          </R2Section>
        </R2Page>
      );
      case "providers": return (
        <R2Page title="Choose a provider" subtitle={<>{model.name} · Same version on both services</>} tag={TAG} back={{ onClick: () => go("models"), label: "Back to models" }}>
          <h2 className="text-[17px] font-semibold text-ink">Rates per 1,000 tokens</h2>
          <div role="radiogroup" aria-label="Provider" className="mt-3 grid gap-3">
            {model.offers.map((o) => <OfferCard key={o.id} offer={o} selected={o.id === offerId} onSelect={() => { setOfferId(o.id); setQuote(null); }} onOpen={() => { setOfferId(o.id); go(o.id === "lake" ? "lake" : "north"); }} />)}
          </div>
          <dl className="mt-5"><R2Line label="Agon fee per reply" value={formatCredits(FEE_PER_REPLY)} /></dl>
          <p className="mt-3 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">Tokens are pieces of text. You pay for the request and the reply. Check data handling before choosing a provider.</p>
          <div className="mt-8"><R2Button onClick={() => go("compose")}>Write a request with {offer.name} <Arrow /></R2Button></div>
        </R2Page>
      );
      case "north": case "lake": {
        const o = model.offers.find((x) => x.id === state)!;
        return (
          <R2Page title={o.name} subtitle={<>{model.name} · {o.modelVersion}</>} tag={TAG} back={{ onClick: () => go("providers"), label: "Back to providers" }}>
            <dl className="divide-y divide-[color:var(--r2-edge)]">
              <R2Line label="Input per 1,000 tokens" value={ratePer1k(o.inputPer1k)} />
              <R2Line label="Reply per 1,000 tokens" value={ratePer1k(o.outputPer1k)} />
              <R2Line label="Runs in" value={o.region} />
              <R2Line label="Keeps your text" value={o.retention} />
              <R2Line label="Training" value={o.trainingUse} />
              <R2Line label="Price list" value={o.rateVersion} />
            </dl>
            <p className="mt-4 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">Your request goes to {o.name}. Agon never switches provider without asking you.</p>
            <div className="mt-8"><R2Button onClick={() => { setOfferId(o.id); setQuote(null); go("compose"); }}>Use {o.name} <Arrow /></R2Button></div>
          </R2Page>
        );
      }
      case "compose": return (
        <R2Page title="Write a request" subtitle={<>{model.name} · {offer.name}</>} tag={TAG} back={{ onClick: () => go("providers"), label: "Back to providers" }}>
          {notice ? <div className="mb-4"><R2Notice tone="attention" title="Review again" role="status">{notice}</R2Notice></div> : null}
          <label htmlFor="model-request" className="block rounded-[20px] border border-[color:var(--r2-stroke)] p-4 focus-within:ring-2 focus-within:ring-[color:var(--r2-action)]">
            <span className="text-[13px] text-[color:var(--r2-muted)]">Your instructions</span>
            <textarea id="model-request" value={text} onChange={(e) => { setText(e.target.value); setQuote(null); }} rows={5} maxLength={2000}
              className="mt-2 block w-full resize-y bg-transparent text-[17px] leading-[24px] text-ink focus:outline-none" />
            <span className="mt-3 block text-[13px] text-[color:var(--r2-muted)]">About {EXAMPLE_INPUT_TOKENS} tokens in this example</span>
          </label>
          <fieldset className="mt-6">
            <legend className="text-[15px] text-[color:var(--r2-muted)]">Reply limit</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {REPLY_LIMITS.map((n) => (
                <label key={n} className={`r2-press flex min-h-11 cursor-pointer items-center justify-center rounded-[12px] border text-[15px] font-medium ${replyLimit === n ? "border-[color:var(--r2-action)] bg-[color:var(--r2-accent-surface)] text-ink" : "border-[color:var(--r2-edge)] text-[color:var(--r2-muted)]"}`}>
                  <input type="radio" name="reply-limit" value={n} checked={replyLimit === n} onChange={() => { setReplyLimit(n); setQuote(null); }} className="sr-only" />
                  <span className="r2-num">{n} tokens</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mt-4 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">The reply stops at this limit. You&apos;ll review the maximum cost before sending.</p>
          <div className="mt-8 grid gap-2">
            <R2Button onClick={reviewCost} disabled={text.trim().length < 8}>Review cost <Arrow /></R2Button>
            <R2Button variant="text" onClick={() => go("providers")}>Change provider</R2Button>
          </div>
        </R2Page>
      );
      case "authmodel": return (
        <R2Page title="Sign in to run" subtitle="Your request stays here while you sign in." tag={TAG} back={{ onClick: () => go("compose"), label: "Back to your request" }}>
          <R2Notice tone="waiting" title="Nothing has been sent">Your text has not left this page. After you sign in you review the maximum cost before anything runs.</R2Notice>
          <div className="mt-6 flex justify-center"><LoginButton variant="r2" /></div>
          <div className="mt-6"><R2Button onClick={() => { if (me) reviewCost(); }} disabled={!me}>Continue to review <Arrow /></R2Button></div>
        </R2Page>
      );
      case "quote": case "stale": case "limit": {
        if (!quote) return null;
        const stale = state === "stale";
        const over = state === "limit";
        return (
          <R2Page title={stale ? "Quote expired" : over ? "Above your limit" : "Review one reply"} subtitle={<>{model.name} · {offer.name}</>} tag={TAG} back={{ onClick: () => go("compose"), label: "Back to your request" }}>
            <motion.div {...view}>
              <div className="rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-5">
                <p className="text-[15px] text-[color:var(--r2-evidence)]">Maximum charge</p>
                <p className="mt-2 flex items-baseline gap-3"><span className="r2-num text-[44px] font-bold leading-none text-ink">{formatCredits(quote.maximum)}</span><span className="text-[15px] text-[color:var(--r2-evidence)]">test credits</span></p>
              </div>
              <dl className="mt-4">
                <R2Line label={<>Input · {quote.inputTokens} tokens</>} value={formatCredits(quote.input)} />
                <R2Line label={<>Reply · up to {quote.replyLimit}</>} value={formatCredits(quote.maxReply)} />
                <R2Line label="Agon fee" value={formatCredits(quote.fee)} />
                <div className="border-t border-[color:var(--r2-edge)]"><R2Line label="Available" value={`${formatCredits(balance)} test credits`} /></div>
              </dl>
              {stale ? <div className="mt-4"><R2Notice tone="attention" title="This price has expired" role="alert">Nothing was charged. Get a fresh price before running.</R2Notice></div> : null}
              {over ? <div className="mt-4"><R2Notice tone="attention" title="Above your limit" role="alert">The maximum is more than you have available. Lower the reply limit or add test credits. Nothing was charged.</R2Notice></div> : null}
              {!stale && !over ? <p className="mt-4 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">Price valid until {new Date(quote.expiresAtMs).toISOString().slice(11, 16)} UTC. You pay for actual use plus the fee. No automatic follow-up. Your text goes to {offer.name}.</p> : null}
              <div className="mt-8 grid gap-2">
                {stale ? <R2Button onClick={reviewCost}>Get a fresh price <Arrow /></R2Button>
                  : over ? <R2Button onClick={() => go("compose")}>Change the reply limit <Arrow /></R2Button>
                  : <R2Button onClick={runOnce}>Run once, up to {formatCredits(quote.maximum)} <Arrow /></R2Button>}
                <R2Button variant="text" onClick={() => go("compose")}>Cancel</R2Button>
              </div>
            </motion.div>
          </R2Page>
        );
      }
      case "running": return (
        <R2Page title="Writing your reply" subtitle={<>{model.name} · {offer.name}</>} tag={TAG}>
          <div role="status" aria-live="polite"><R2Notice tone="waiting" title="Working">{offer.name} is writing. The cost can&apos;t go above {quote ? formatCredits(quote.maximum) : "the maximum you approved"} test credits. Leaving this page does not stop or repeat it.</R2Notice></div>
        </R2Page>
      );
      case "answer": return (
        <R2Page title="Bakery description" subtitle={<>{model.name} · {offer.name}</>} tag={TAG}>
          <motion.div initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: 1 }} transition={reduced ? { duration: 0 } : R2_MOTION.confirm}>
            <p role="status" className="text-[15px] font-semibold text-[color:var(--r2-ok)]">✓ Reply ready</p>
            <div className="mt-3 rounded-[20px] bg-[color:var(--r2-soft)] p-5 text-[17px] leading-[26px] text-ink">{EXAMPLE_REPLY}</div>
            <p className="mt-3 text-[13px] text-[color:var(--r2-muted)]">Example reply. No model was called.</p>
            <div className="mt-8 grid gap-2">
              <R2Button onClick={() => go("usage")}>View usage receipt <Arrow /></R2Button>
              <R2Button variant="text" onClick={() => { ran.current = null; setQuote(null); setReceipt(null); go("compose"); }}>Write a new request</R2Button>
            </div>
          </motion.div>
        </R2Page>
      );
      case "usage": return receipt ? (
        <R2Page title="Usage receipt" subtitle={<>{model.name} · {offer.name}</>} tag={TAG}>
          <p className="r2-num text-[44px] font-bold leading-none text-ink">{formatCredits(receipt.charged)}</p>
          <p className="mt-2 text-[15px] text-[color:var(--r2-ok)]">✓ test credits charged</p>
          <dl className="mt-6">
            <R2Line label={<>Input · {quote?.inputTokens ?? EXAMPLE_INPUT_TOKENS} tokens</>} value={formatCredits(receipt.input)} />
            <R2Line label={<>Reply · {receipt.replyTokens} tokens</>} value={formatCredits(receipt.reply)} />
            <R2Line label="Agon fee" value={formatCredits(receipt.fee)} />
            <div className="border-t border-[color:var(--r2-edge)]"><R2Line label="Original limit" value={formatCredits(receipt.limit)} /></div>
            <R2Line strong label="Unused" value={formatCredits(receipt.unused)} />
          </dl>
          <p className="mt-3 text-[13px] text-[color:var(--r2-muted)]">The unused amount was never charged. It is not a refund.</p>
          <div className="mt-8 grid gap-2">
            <R2Button onClick={() => go("answer")}>Open reply <Arrow /></R2Button>
            <R2Button variant="text" href="/support">Payment help</R2Button>
          </div>
        </R2Page>
      ) : null;
      case "interrupted": return (
        <R2Page title="Reply interrupted" subtitle={<>{model.name} · {offer.name}</>} tag={TAG}>
          <R2Notice tone="attention" title="Checking usage" role="status">We&apos;re checking what the provider processed. Don&apos;t pay again. The final cost can&apos;t exceed {quote ? formatCredits(quote.maximum) : "0.060"} test credits.</R2Notice>
          <dl className="mt-4"><R2Line label="Payment" value="Unconfirmed" /></dl>
          <div className="mt-8 grid gap-2">
            <R2Button onClick={() => go("partial")}>Check this request <Arrow /></R2Button>
            <R2Button variant="text" href="/support">Get help</R2Button>
          </div>
        </R2Page>
      );
      case "partial": return receipt ? (
        <R2Page title="Reply stopped" subtitle={<>{model.name} · {offer.name}</>} tag={TAG}>
          <div className="rounded-[20px] bg-[color:var(--r2-soft)] p-5"><p className="text-[16px] font-semibold text-ink">Partial reply</p><p className="mt-2 text-[15px] text-ink">&ldquo;{EXAMPLE_PARTIAL}&rdquo;</p></div>
          <dl className="mt-4">
            <R2Line label={<>Input · {EXAMPLE_INPUT_TOKENS} tokens</>} value={formatCredits(receipt.input)} />
            <R2Line label={<>Reply · {receipt.replyTokens} tokens</>} value={formatCredits(receipt.reply)} />
            <R2Line label="Agon fee" value={receipt.feeWaived ? "Waived (example policy)" : formatCredits(receipt.fee)} />
            <div className="border-t border-[color:var(--r2-edge)]"><R2Line strong label="Charged" value={`${formatCredits(receipt.charged)} test credits`} /></div>
          </dl>
          <div className="mt-8 grid gap-2">
            <R2Button onClick={() => { ran.current = null; setQuote(null); setReceipt(null); go("compose"); }}>Review a new request <Arrow /></R2Button>
            <R2Button variant="text" href="/support">Get help</R2Button>
          </div>
        </R2Page>
      ) : null;
      case "unavailable": return (
        <R2Page title="Provider offline" subtitle={<>{model.name} · {offer.name}</>} tag={TAG} back={{ onClick: () => go("providers"), label: "Back to providers" }}>
          <R2Notice tone="attention" title="Not available right now" role="alert">{offer.name} isn&apos;t taking requests. Nothing was sent or charged. Agon won&apos;t move your request to another provider on its own.</R2Notice>
          <div className="mt-8 grid gap-2">
            <R2Button onClick={() => go("providers")}>Choose a provider <Arrow /></R2Button>
            <R2Button variant="text" href="/">Back to Home</R2Button>
          </div>
        </R2Page>
      );
    }
  })();

  return (
    <div ref={heading}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={state} initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: 1 }} exit={{ opacity: reduced ? 1 : 0 }} transition={reduced ? { duration: 0 } : R2_MOTION.select}>
          {body}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function OfferCard({ offer, selected, onSelect, onOpen }: { offer: ProviderOffer; selected: boolean; onSelect: () => void; onOpen: () => void }) {
  return (
    <div className={`relative rounded-[20px] p-5 ${selected ? "bg-[color:var(--r2-evidence-surface)]" : "bg-[color:var(--r2-soft)]"}`}>
      {selected ? <motion.span layoutId="offer-selected" transition={R2_MOTION.select} aria-hidden className="pointer-events-none absolute inset-0 rounded-[20px] ring-2 ring-[color:var(--r2-evidence)]" /> : null}
      <div className="flex items-center justify-between gap-3">
        <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className="min-h-11 text-left text-[17px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
          {offer.name}{selected ? <span className="ml-2 text-[13px] font-medium text-[color:var(--r2-evidence)]">Selected</span> : null}
        </button>
        <button type="button" onClick={onOpen} className="min-h-11 rounded-[12px] px-2 text-[13px] font-medium text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">Data and terms</button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-4">
        <div><p className="text-[13px] text-[color:var(--r2-muted)]">Input</p><p className="r2-num text-[17px] font-semibold text-ink">{ratePer1k(offer.inputPer1k)}</p></div>
        <div><p className="text-[13px] text-[color:var(--r2-muted)]">Output</p><p className="r2-num text-[17px] font-semibold text-ink">{ratePer1k(offer.outputPer1k)}</p></div>
      </div>
      <p className="mt-3 text-[13px] text-[color:var(--r2-muted)]">{offer.region} · {offer.retention}</p>
    </div>
  );
}

function PreviewNote() {
  return <R2Notice tone="attention" title="Preview with example data">Model names, providers, prices and data terms on these screens are examples. No model is called and nothing is charged.</R2Notice>;
}

function LayersIcon() {
  return <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m12 3.5 8.5 4.5L12 12.5 3.5 8Z" /><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5" /></svg>;
}
function ReceiptIcon() {
  return <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3Z" /><path d="M9 8h6M9 11.5h6M9 15h4" /></svg>;
}
