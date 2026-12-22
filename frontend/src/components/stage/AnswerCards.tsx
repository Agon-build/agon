"use client";

import { useState, type ReactNode } from "react";

import { R2Inline, R2Line, R2Notice, R2Section, type Tone } from "@/components/r2/ui";
import { fieldLabel, fieldValue, isData, splitLead } from "@/lib/agon/answer-r2";
import type { AnswerView, ComparisonAnswerView, ForecastAnswerView, ImageAnswerView, PricesAnswerView, RulesAnswerView, ScoutAnswerView, WatchAnswerView } from "@/lib/agon/route-view";
import type { LiveView } from "@/lib/agon/stage-types";
import { ProbabilityDuel } from "./ProbabilityDuel";

/// Answer cards. Only the quote comparison is drawn (R2 key "result", 41:2169); the others follow
/// it: one tinted card that says the result, then its details on the page.

const linkCls = "break-words text-ink underline decoration-[color:var(--r2-stroke)] underline-offset-4 hover:text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";
const small = "text-[13px] leading-[18px] text-[color:var(--r2-muted)]";

export function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className={linkCls}>{children}</a>;
}

/// The card that carries the result. The heading says it in words, so colour is never the only signal.
export function ResultCard({ tone, title, children }: { tone: Tone; title: ReactNode; children?: ReactNode }) {
  const key = tone === "action" ? "accent" : tone;
  return (
    <section aria-labelledby="answer-heading" className="stage-print rounded-[20px] p-5" style={{ background: `var(--r2-${key}-surface)` }}>
      <h2 id="answer-heading" className="break-words text-[22px] font-bold leading-[28px]" style={{ color: `var(--r2-${tone})` }}>{title}</h2>
      {children}
    </section>
  );
}

function Market({ question, url }: { question: string | null; url: string | null }) {
  if (!question) return null;
  return <p className="mt-2 break-words text-[15px] leading-[22px] text-ink">{url ? <OutLink href={url}>{question}</OutLink> : question}</p>;
}

function ComparisonAnswer({ view }: { view: ComparisonAnswerView }) {
  return (
    <ResultCard tone="ok" title={view.answer}>
      <p className="mt-2 text-[15px] leading-[22px] text-ink">{view.basis}</p>
      <ul className="mt-4 border-t border-[color:var(--r2-edge)] pt-2">
        {view.offers.map((o) => (
          <li key={o.seller} className="py-2.5">
            <p className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 break-words text-[17px] font-bold text-ink">{o.seller}</span>
              <span className="r2-num max-w-[60%] shrink-0 text-right text-[17px] font-bold text-ink">{o.total}</span>
            </p>
            {o.breakdown ? <p className="mt-0.5 break-words text-[14px] leading-[20px] text-ink">{o.breakdown}</p> : null}
          </li>
        ))}
      </ul>
      {view.assumptions.length > 0 ? (
        <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-1 border-t border-[color:var(--r2-edge)] pt-3">
          {view.assumptions.map((a) => <li key={a} className={small}>{a}</li>)}
        </ul>
      ) : null}
    </ResultCard>
  );
}

const RISK_TONE = { low: "ok", medium: "attention", high: "error" } as const;

function RulesAnswer({ view }: { view: RulesAnswerView }) {
  return (
    <div>
      <ResultCard tone={RISK_TONE[view.risk]} title={view.riskText}><Market question={view.marketQuestion} url={view.marketUrl} /></ResultCard>
      {view.decides.length > 0 ? (
        <R2Section id="decides-heading" title="What decides it">
          <dl className="divide-y divide-[color:var(--r2-edge)]">
            {view.decides.map((d) => (
              <div key={d.label} className="py-3">
                <dt className={small}>{d.label}</dt>
                <dd className="mt-0.5 break-words text-[15px] leading-[22px] text-ink">{d.text}</dd>
              </div>
            ))}
          </dl>
        </R2Section>
      ) : null}
      <R2Section id="traps-heading" title="Traps in the rules">
        {view.traps.length > 0 ? (
          <ol className="grid grid-cols-[minmax(0,1fr)] gap-5">
            {view.traps.map((t, i) => (
              <li key={i} className="min-w-0">
                <p className={small}>{t.label}</p>
                <p className="mt-1 break-words text-[15px] font-medium leading-[22px] text-ink">{t.explain}</p>
                <blockquote className="mt-2 break-words rounded-[12px] bg-[color:var(--r2-soft)] px-4 py-3 text-[14px] leading-[20px] text-ink">“{t.quote}”</blockquote>
              </li>
            ))}
          </ol>
        ) : <p className="text-[15px] leading-[22px] text-ink">No traps found in these rules.</p>}
        <p className={`mt-4 ${small}`}>Each quote was checked word for word against the rules.</p>
      </R2Section>
    </div>
  );
}

function WatchAnswer({ view }: { view: WatchAnswerView }) {
  return (
    <div>
      <ResultCard tone="ok" title="Settlement alerts are on">
        <p className="mt-2 text-[15px] leading-[22px] text-ink">You hear when settlement starts, is challenged or finishes, and if the rules change.</p>
        <p className="mt-2 text-[15px] leading-[22px] text-ink">Alerts come to your bell, and to Telegram if it is linked.</p>
      </ResultCard>
      <R2Section id="watched-heading" title={view.markets.length === 1 ? "The market you watch" : "The markets you watch"}>
        <ul className="divide-y divide-[color:var(--r2-edge)]">
          {view.markets.map((m) => <li key={m.url} className="py-3 text-[15px] leading-[22px]"><OutLink href={m.url}>{m.question}</OutLink></li>)}
        </ul>
        <p className={`mt-2 ${small}`}>Ends when every market settles, or on {view.until}.</p>
        <div className="-ml-2 mt-1"><R2Inline href={view.watchPath}>Follow your markets</R2Inline></div>
      </R2Section>
    </div>
  );
}

const VERDICT_TONE = { tradeable: "ok", watch: "attention", avoid: "error" } as const;

function ScoutAnswer({ view }: { view: ScoutAnswerView }) {
  return (
    <div>
      <ResultCard tone={VERDICT_TONE[view.verdict]} title={view.verdictText}>
        <Market question={view.marketQuestion} url={view.marketUrl} />
        {view.flags.length > 0 ? (
          <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] list-disc gap-2 border-t border-[color:var(--r2-edge)] pl-5 pt-4 text-[15px] leading-[22px] text-ink">
            {view.flags.map((f) => <li key={f} className="break-words">{f}</li>)}
          </ul>
        ) : <p className="mt-4 border-t border-[color:var(--r2-edge)] pt-4 text-[15px] leading-[22px] text-ink">The price, spread, liquidity, order book and rules all pass Scout&apos;s checks.</p>}
      </ResultCard>
      <R2Section id="market-heading" title="The market now">
        <dl>{view.metrics.map((m) => <R2Line key={m.label} label={m.label} value={m.value} />)}</dl>
        {view.readLine ? <p className={`mt-1 ${small}`}>{view.readLine}</p> : null}
      </R2Section>
      {view.sections.map((s, i) => (
        <R2Section key={s.title} id={`market-part-${i}`} title={s.title}>
          <dl>{s.rows.map((row) => <R2Line key={row.label} label={row.label} value={row.value} />)}</dl>
        </R2Section>
      ))}
      {view.missingLine ? <p className={`mt-4 ${small}`}>{view.missingLine}</p> : null}
      {view.rulesNote ? <R2Section id="rules-note-heading" title="The rules"><p className="break-words text-[15px] leading-[22px] text-ink">{view.rulesNote}</p></R2Section> : null}
      <p className={`mt-6 ${small}`}>A market check, not financial advice.</p>
    </div>
  );
}

function ForecastAnswer({ view }: { view: ForecastAnswerView }) {
  return (
    <div>
      <ProbabilityDuel answer={view.answer} readLine={view.readLine} />
      {view.sources.length > 0 ? (
        <R2Section id="sources-heading" title="News it read">
          <ul className="divide-y divide-[color:var(--r2-edge)]">
            {view.sources.map((s) => (
              <li key={s.url} className="py-3 text-[15px] leading-[22px]">
                <OutLink href={s.url}>{s.title}</OutLink>
                {s.published ? <p className={`mt-0.5 ${small}`}>{s.published}</p> : null}
              </li>
            ))}
          </ul>
        </R2Section>
      ) : null}
    </div>
  );
}

function ImageAnswer({ view }: { view: ImageAnswerView }) {
  const [broken, setBroken] = useState(false);
  return (
    <section aria-labelledby="answer-heading" className="stage-print">
      <h2 id="answer-heading" className="text-[22px] font-bold leading-[28px] text-ink">Your image</h2>
      {broken ? (
        <div className="mt-4"><R2Notice tone="error" title="The image did not load" role="alert">The service that made it may have removed the file.</R2Notice></div>
      ) : (
        // The image comes from the service that was paid; it is shown as it was sent.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={view.src} alt={view.caption ?? "The image the service made"} onError={() => setBroken(true)} className="mt-4 max-h-[32rem] w-full rounded-[20px] bg-[color:var(--r2-soft)] object-contain" />
      )}
      {view.caption ? <p className="mt-3 break-words text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{view.caption}</p> : null}
      {view.src.startsWith("https://") ? <a href={view.src} target="_blank" rel="noreferrer" className={`${linkCls} mt-1 inline-flex min-h-11 items-center text-[15px]`}>Open full size</a> : null}
    </section>
  );
}

function PricesAnswer({ view }: { view: PricesAnswerView }) {
  return (
    <ResultCard tone="ok" title={view.prices.length === 1 ? "Price" : "Prices"}>
      <dl className="mt-3 divide-y divide-[color:var(--r2-edge)] border-t border-[color:var(--r2-edge)]">
        {view.prices.map((p) => (
          <div key={p.label} className="flex items-baseline justify-between gap-4 py-3">
            <dt className="min-w-0 break-words text-[17px] font-semibold text-ink">{p.label}</dt>
            <dd className="r2-num text-right text-[22px] font-bold leading-[28px] text-ink">{p.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] leading-[18px] text-ink">{view.readLine ? `${view.readLine}, from DefiLlama` : "From DefiLlama"}</p>
    </ResultCard>
  );
}

/// An answer in words. JSON keeps its shape; a long one scrolls inside the card and takes keyboard focus.
function TextAnswer({ text }: { text: string }) {
  const data = isData(text);
  return (
    <ResultCard tone="ok" title="The answer">
      <div tabIndex={0} role="group" aria-label="Answer text" className={`mt-3 max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-[8px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] ${data ? "font-mono text-[13px] leading-[20px]" : "text-[16px] leading-[24px]"}`}>{text}</div>
    </ResultCard>
  );
}

function RowsAnswer({ rows }: { rows: { label: string; value: string }[] }) {
  const { lead, rest } = splitLead(rows);
  const lines = rest.map((r) => {
    const v = fieldValue(r.value);
    return (
      <div key={r.label} className="py-3">
        <dt className={small}>{fieldLabel(r.label)}</dt>
        <dd className={`mt-0.5 break-words text-ink ${v.kind === "data" ? "font-mono text-[13px] leading-[20px]" : "text-[15px] leading-[22px]"}`}>{v.kind === "link" ? <OutLink href={v.url}>{v.text}</OutLink> : v.text}</dd>
      </div>
    );
  });
  if (lead === null) {
    return (
      <section aria-labelledby="answer-heading" className="stage-print">
        <h2 id="answer-heading" className="text-[22px] font-bold leading-[28px] text-ink">The answer</h2>
        <dl className="mt-2 divide-y divide-[color:var(--r2-edge)]">{lines}</dl>
      </section>
    );
  }
  return (
    <div>
      <ResultCard tone="ok" title={lead} />
      {rest.length > 0 ? <R2Section id="details-heading" title="Details"><dl className="divide-y divide-[color:var(--r2-edge)]">{lines}</dl></R2Section> : null}
    </div>
  );
}

export function AnswerCard({ view }: { view: AnswerView }) {
  switch (view.kind) {
    case "comparison": return <ComparisonAnswer view={view} />;
    case "rules": return <RulesAnswer view={view} />;
    case "watch": return <WatchAnswer view={view} />;
    case "scout": return <ScoutAnswer view={view} />;
    case "forecast": return <ForecastAnswer view={view} />;
    case "image": return <ImageAnswer view={view} />;
    case "prices": return <PricesAnswer view={view} />;
    case "text": return <TextAnswer text={view.text} />;
    case "rows": return <RowsAnswer rows={view.rows} />;
  }
}

/// Shown above an answer that holds text reading like instructions, or hidden text.
export function AnswerWarning({ warning }: { warning: NonNullable<LiveView["warning"]> }) {
  return (
    <R2Notice tone="attention" title="Read with care" role="alert">
      <p>{warning.message}</p>
      <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 border-t border-[color:var(--r2-edge)] pt-3">
        {warning.found.map((f) => <li key={f.kind}><span className="font-semibold">{f.label}:</span> <span className="break-words">{f.excerpt}</span></li>)}
      </ul>
    </R2Notice>
  );
}
