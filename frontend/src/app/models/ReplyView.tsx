"use client";

import { useEffect, useRef, useState } from "react";

import { LoginButton } from "@/components/pengu/LoginButton";
import { Arrow, Chevron, R2Button, R2Copy, R2Figure, R2Line, R2Notice, R2Page } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { getRequest, type ModelRequestView } from "@/lib/agon/model-api";
import { pollDelay, screenFor } from "@/lib/agon/model-view";
import { StageApiError } from "@/lib/agon/stage";

import { ReplyText } from "./ReplyText";

const TAG = "Test money";
const BACK = { href: "/work", label: "Back to My work" };

/// One request, read from the server until nothing more will change. Opening or leaving this
/// page never starts, repeats or stops anything.
export function ReplyView({ id, seed, signedIn, checking, onNew, onReview }: {
  id: string; seed: ModelRequestView | null; signedIn: boolean; checking: boolean; onNew: () => void; onReview: (() => void) | null;
}) {
  const [r, setR] = useState<ModelRequestView | null>(seed);
  const [missing, setMissing] = useState(false);
  const [ended, setEnded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [receipt, setReceipt] = useState(false);
  const { show, lines, exact } = useMoney();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!signedIn) return;
    let live = true, timer = 0;
    const began = Date.now();
    const ask = async () => {
      let next: number | null = 5_000;
      try {
        const { request } = await getRequest(id);
        if (!live) return;
        setR(request); setOffline(false);
        next = pollDelay(request.state, Date.now() - began);
      } catch (e) {
        if (!live) return;
        if (e instanceof StageApiError && e.status === 404) { setMissing(true); return; }
        if (e instanceof StageApiError && e.status === 401) { setEnded(true); return; }
        setOffline(true);
      }
      if (next !== null) timer = window.setTimeout(ask, next);
    };
    void ask();
    return () => { live = false; window.clearTimeout(timer); };
  }, [id, signedIn]);

  const screen = r ? screenFor(r) : null;
  const heading = receipt ? "Receipt" : screen?.title;
  const last = useRef(heading);
  useEffect(() => {
    if (last.current !== heading) { last.current = heading; box.current?.querySelector("h1")?.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  }, [heading]);

  if (!signedIn || ended) {
    return (
      <R2Page title="Your reply" back={BACK}>
        {checking ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Checking your sign-in.</p> : (
          <>
            <R2Notice tone="waiting" title="Sign in to see this reply">Only the account that asked can open it.</R2Notice>
            <div className="mt-6 flex justify-center"><LoginButton variant="r2" /></div>
          </>
        )}
      </R2Page>
    );
  }
  if (missing) {
    return (
      <R2Page title="Reply not found" back={BACK}>
        <R2Notice tone="attention" title="Not in this account">It may belong to another account.</R2Notice>
        <div className="mt-8"><R2Button href="/work">Open My work</R2Button></div>
      </R2Page>
    );
  }
  const trouble = offline ? <div className="mt-4"><R2Notice tone="attention" title="Can't reach Agon" role="status">Still checking. You don&apos;t need to pay again.</R2Notice></div> : null;
  if (!r || !screen) {
    return <R2Page title="Your reply" back={BACK}><p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading your reply.</p>{trouble}</R2Page>;
  }

  const subtitle = <>{r.name}{r.provider ? <> · {r.provider}</> : null}</>;
  if (receipt && r.receipt) {
    const x = r.receipt;
    const split = lines([x.input, x.reply, x.fee, -Number(x.coveredByAgon)], x.charged);
    const charge = exact("You paid exactly", x.charged);
    return (
      <div ref={box}>
        <R2Page title="Receipt" subtitle={subtitle} tag={TAG} back={{ onClick: () => setReceipt(false), label: "Back to your reply" }}>
          <R2Figure value={split.total} unit="test money charged" size={40} unitClass="text-[15px] text-[color:var(--r2-ok)]" />
          <dl className="mt-6">
            <R2Line label={`Your text, ${x.inputTokens} tokens`} value={split.parts[0]} />
            <R2Line label={`Reply, ${x.outputTokens} tokens`} value={split.parts[1]} />
            <R2Line label="Agon fee" value={split.parts[2]} />
            {Number(x.coveredByAgon) > 0 ? <R2Line label="Covered by Agon" value={split.parts[3]} /> : null}
            <R2Line divider label="The most it could cost" value={show(r.maximum)} />
            <R2Line label="Never charged" value={show(x.unused)} />
          </dl>
          {charge ? <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{charge}</p> : null}
          <div className="mt-8 grid gap-2">
            <R2Button onClick={() => setReceipt(false)}>Back to your reply</R2Button>
            <R2Button variant="text" href="/support">Payment help</R2Button>
          </div>
          {x.txUrl ? (
            <details className="group mt-8 border-t border-[color:var(--r2-edge)]">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] [&::-webkit-details-marker]:hidden">Technical details<span className="rotate-90 group-open:-rotate-90"><Chevron /></span></summary>
              <a href={x.txUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-[12px] text-[15px] font-medium text-[color:var(--r2-action)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">See the payment record</a>
            </details>
          ) : null}
        </R2Page>
      </div>
    );
  }

  const writing = r.state === "reserved" || r.state === "running";
  const open = screen.tone === "waiting"; // a new request would be refused until this one ends
  return (
    <div ref={box}>
      <R2Page title={screen.title} subtitle={subtitle} tag={TAG} back={BACK}>
        {writing ? (
          <R2Notice tone="waiting" title="Working" role="status">This can take a minute or two. You can leave and find it in My work.</R2Notice>
        ) : null}
        {r.warning ? (
          <div className="mb-4"><R2Notice tone="attention" title="Read with care" role="alert">
            {r.warning.message}
            <ul className="mt-2 space-y-1">{r.warning.found.map((f) => <li key={f.kind}><span className="font-semibold">{f.label}:</span> <span className="break-words font-mono text-[13px]">{f.excerpt}</span></li>)}</ul>
          </R2Notice></div>
        ) : null}
        {r.reply !== null ? (
          <>
            <ReplyText text={r.reply} />
            <div className="mt-2 flex items-start justify-between gap-4">
              <p className="py-2 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Replies can be wrong. Check facts before you rely on them. They don&apos;t reflect Anthropic&apos;s views.</p>
              <R2Copy text={r.reply} />
            </div>
          </>
        ) : null}
        {screen.line && !writing ? (
          r.reply !== null
            ? <p role="status" className={`mt-3 text-[15px] font-semibold ${screen.tone === "waiting" ? "text-[color:var(--r2-waiting)]" : screen.tone === "ok" ? "text-ink" : "text-[color:var(--r2-attention)]"}`}>{screen.line}</p>
            : <R2Notice tone={screen.tone} title={screen.title} role="status">{screen.line}</R2Notice>
        ) : null}
        {trouble}
        <div className="mt-8 grid gap-2">
          {r.receipt ? <R2Button onClick={() => setReceipt(true)}>See the receipt <Arrow /></R2Button> : null}
          {r.state === "quoted" && onReview ? <R2Button onClick={onReview}>Back to the price <Arrow /></R2Button> : null}
          {open ? <R2Button variant="text" href="/work">Open My work</R2Button> : <R2Button variant={r.receipt || (r.state === "quoted" && onReview) ? "text" : "primary"} onClick={onNew}>New request</R2Button>}
        </div>
      </R2Page>
    </div>
  );
}
