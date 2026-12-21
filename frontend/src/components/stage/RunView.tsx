import { answerView, type AnswerView, type ComparisonAnswerView, type ForecastAnswerView, type ImageAnswerView, type PricesAnswerView, type RulesAnswerView, type ScoutAnswerView, type WatchAnswerView } from "@/lib/agon/route-view";
import type { LiveView } from "@/lib/agon/stage-types";
import { unitFor } from "@/lib/agon/explore-r2";
import { failureText } from "@/lib/agon/stage-copy";
import { isTerminal, ledgerRows, workingNotice } from "@/lib/agon/stage-view";
import { HaggleTape } from "./HaggleTape";
import { LedgerTape } from "./LedgerTape";
import { MoneyFlow } from "./MoneyFlow";
import { ProbabilityDuel } from "./ProbabilityDuel";

/// R2 status callout (frames pending 41:2115, rejected 41:4371): the status word in the tone's
/// colour, then one plain sentence. Colour is never the only signal.
const NOTICE_TONE = {
  attention: { ink: "var(--r2-attention)", surface: "var(--r2-attention-surface)" },
  waiting: { ink: "var(--r2-waiting)", surface: "var(--r2-waiting-surface)" },
  error: { ink: "var(--r2-error)", surface: "var(--r2-error-surface)" },
} as const;
function Notice({ tone, eyebrow, title, body }: { tone: keyof typeof NOTICE_TONE; eyebrow: string; title: string; body: string }) {
  return (
    <section role="status" className="stage-print rounded-[20px] p-5" style={{ background: NOTICE_TONE[tone].surface }}>
      <p className="text-[16px] font-semibold leading-[22px]" style={{ color: NOTICE_TONE[tone].ink }}>{eyebrow}</p>
      <h2 className="mt-1 break-words text-[20px] font-bold leading-[26px] text-ink">{title}</h2>
      <p className="mt-2 text-[15px] leading-[22px] text-ink">{body}</p>
    </section>
  );
}

function RulesAnswer({ view }: { view: RulesAnswerView }) {
  return (
    <section aria-labelledby="answer-heading" className="stage-print border border-[color:var(--hairline-strong)] bg-canvas-2 p-5 sm:p-7">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink"><span aria-hidden className="inline-block size-2 bg-[color:var(--ok)]" />Delivered</p>
      <h2 id="answer-heading" className="mt-3 text-3xl font-medium leading-tight tracking-[-.03em] text-ink sm:text-4xl">The rules</h2>
      {view.marketQuestion ? (
        <p className="mt-4 break-words text-sm leading-6 text-ink-2">
          {view.marketUrl ? <a href={view.marketUrl} target="_blank" rel="noreferrer" className="underline decoration-[color:var(--hairline-strong)] underline-offset-4 hover:text-ink">{view.marketQuestion}</a> : view.marketQuestion}
        </p>
      ) : null}
      <p className="mt-5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink">
        <span aria-hidden className={`inline-block h-2 w-2 ${view.risk === "low" ? "bg-[color:var(--ok)]" : "bg-[color:var(--warn)]"}`} />
        {view.riskText}
      </p>
      {view.decides.length > 0 ? (
        <dl className="mt-5 divide-y divide-[color:var(--hairline)] border-y border-[color:var(--hairline)]">
          {view.decides.map((d) => (
            <div key={d.label} className="grid gap-1 py-2.5 sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)] sm:gap-4">
              <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-3">{d.label}</dt>
              <dd className="break-words text-sm leading-6 text-ink">{d.text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {view.traps.length > 0 ? (
        <ol className="mt-6 space-y-5">
          {view.traps.map((t, i) => (
            <li key={i} className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3">{t.label}</p>
              <p className="mt-1.5 break-words text-sm leading-6 text-ink">{t.explain}</p>
              <blockquote className="mt-2 break-words border-l-2 border-accent pl-3 font-mono text-[12px] leading-5 text-ink-2">“{t.quote}”</blockquote>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-6 text-sm leading-6 text-ink-2">No traps found in these rules.</p>
      )}
      <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3">Quotes checked word for word against the rules</p>
    </section>
  );
}

function WatchAnswer({ view }: { view: WatchAnswerView }) {
  return (
    <section aria-labelledby="answer-heading" className="stage-print border border-[color:var(--hairline-strong)] bg-canvas-2 p-5 sm:p-7">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">Watching</p>
      <h2 id="answer-heading" className="mt-3 text-3xl font-medium leading-tight tracking-[-.03em] text-ink sm:text-4xl">Settlement alerts are on</h2>
      <p className="mt-4 text-sm leading-6 text-ink-2">Alerts arrive in your bell, and in Telegram if it is linked, when settlement starts, is challenged, settles, or the rules change. The watch runs until every market settles, or {view.until}.</p>
      <ul className="mt-5 divide-y divide-[color:var(--hairline)] border-y border-[color:var(--hairline)]">
        {view.markets.map((m) => (
          <li key={m.url} className="py-2.5 text-sm leading-6 text-ink">
            <a href={m.url} target="_blank" rel="noreferrer" className="break-words underline decoration-[color:var(--hairline-strong)] underline-offset-4 hover:text-accent">{m.question}</a>
          </li>
        ))}
      </ul>
      <a href={view.watchPath} className="mt-5 inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.13em] text-ink hover:text-accent">Follow your markets →</a>
    </section>
  );
}

const VERDICT_DOT = { tradeable: "bg-[color:var(--ok)]", watch: "bg-[color:var(--warn)]", avoid: "bg-[color:var(--err)]" } as const;

function ScoutAnswer({ view }: { view: ScoutAnswerView }) {
  return (
    <section aria-labelledby="answer-heading" className="stage-print border border-[color:var(--hairline-strong)] bg-canvas-2 p-5 sm:p-7">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink"><span aria-hidden className="inline-block size-2 bg-[color:var(--ok)]" />Market check</p>
      <h2 id="answer-heading" className="mt-3 flex items-center gap-3 text-4xl font-medium leading-none tracking-[-.04em] text-ink sm:text-6xl">
        <span aria-hidden className={`inline-block size-3 ${VERDICT_DOT[view.verdict]}`} />{view.verdictText}
      </h2>
      {view.marketQuestion ? (
        <p className="mt-4 break-words text-base leading-7 text-ink">
          {view.marketUrl ? <a href={view.marketUrl} target="_blank" rel="noreferrer" className="underline decoration-[color:var(--hairline-strong)] underline-offset-4 hover:text-accent">{view.marketQuestion}</a> : view.marketQuestion}
        </p>
      ) : null}
      {view.readLine ? <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3">{view.readLine}</p> : null}
      <dl className="mt-5 grid grid-cols-2 gap-px border border-[color:var(--hairline)] bg-[color:var(--hairline)] sm:grid-cols-3">
        {view.metrics.map((m) => (
          <div key={m.label} className="bg-canvas-2 p-4">
            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">{m.label}</dt>
            <dd className="mt-2 font-mono text-lg tabular-nums text-ink">{m.value}</dd>
          </div>
        ))}
      </dl>
      {view.sections.map((s) => (
        <div key={s.title} className="mt-5">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-2">{s.title}</h3>
          <dl className="mt-2 grid grid-cols-2 gap-px border border-[color:var(--hairline)] bg-[color:var(--hairline)] sm:grid-cols-3">
            {s.rows.map((row) => (
              <div key={row.label} className="bg-canvas-2 p-4">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">{row.label}</dt>
                <dd className="mt-2 font-mono text-sm tabular-nums text-ink">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      {view.missingLine ? <p className="mt-3 text-xs leading-5 text-ink-3">{view.missingLine}</p> : null}
      {view.flags.length > 0 ? (
        <ul className="mt-5 space-y-2">
          {view.flags.map((f) => (
            <li key={f} className="flex gap-3 text-sm leading-6 text-ink"><span aria-hidden className="mt-2 inline-block size-2 shrink-0 bg-[color:var(--warn)]" />{f}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-sm leading-6 text-ink-2">No flags: the price, spread, liquidity, order book and rules all pass Scout's checks.</p>
      )}
      {view.rulesNote ? <p className="mt-5 border-l-2 border-accent pl-3 text-sm leading-6 text-ink-2">{view.rulesNote}</p> : null}
      <p className="mt-5 text-xs leading-5 text-ink-3">A market check, not financial advice.</p>
    </section>
  );
}

function ForecastAnswer({ view }: { view: ForecastAnswerView }) {
  return (
    <div className="grid gap-4">
      <ProbabilityDuel answer={view.answer} />
      {view.readLine || view.sources.length > 0 ? (
        <section className="stage-print border border-[color:var(--hairline-strong)] bg-canvas-2 p-5 sm:p-6">
          {view.readLine ? <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3">{view.readLine}</p> : null}
          {view.sources.length > 0 ? (
            <>
              <h3 className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-accent">News it read</h3>
              <ul className="mt-3 divide-y divide-[color:var(--hairline)] border-y border-[color:var(--hairline)]">
                {view.sources.map((s) => (
                  <li key={s.url} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-sm leading-6">
                    <a href={s.url} target="_blank" rel="noreferrer" className="min-w-0 break-words text-ink underline decoration-[color:var(--hairline-strong)] underline-offset-4 hover:text-accent">{s.title}</a>
                    {s.published ? <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">{s.published}</span> : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function ImageAnswer({ view }: { view: ImageAnswerView }) {
  return (
    <section aria-labelledby="answer-heading" className="stage-print border border-[color:var(--hairline-strong)] bg-canvas-2 p-5 sm:p-7">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink"><span aria-hidden className="inline-block size-2 bg-[color:var(--ok)]" />Delivered</p>
      <h2 id="answer-heading" className="mt-3 text-3xl font-medium leading-tight tracking-[-.03em] text-ink sm:text-4xl">Your image</h2>
      {/* The image comes from the service that was paid; it is shown as it was sent. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={view.src} alt={view.caption ?? "The image the service made"} className="mt-5 max-h-[32rem] w-full border border-[color:var(--hairline)] bg-canvas object-contain" />
      {view.caption ? <p className="mt-3 text-sm leading-6 text-ink-2">{view.caption}</p> : null}
      {view.src.startsWith("https://") ? <a href={view.src} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.13em] text-ink hover:text-accent">Open full size →</a> : null}
    </section>
  );
}

function PricesAnswer({ view }: { view: PricesAnswerView }) {
  return (
    <section aria-labelledby="answer-heading" className="stage-print border border-[color:var(--hairline-strong)] bg-canvas-2 p-5 sm:p-7">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink"><span aria-hidden className="inline-block size-2 bg-[color:var(--ok)]" />Delivered</p>
      <h2 id="answer-heading" className="mt-3 text-3xl font-medium leading-tight tracking-[-.03em] text-ink sm:text-4xl">Prices</h2>
      <dl className="mt-5 divide-y divide-[color:var(--hairline)] border-y border-[color:var(--hairline)]">
        {view.prices.map((p) => (
          <div key={p.label} className="flex items-baseline justify-between gap-4 py-3">
            <dt className="font-mono text-[12px] uppercase tracking-[0.12em] text-ink-2">{p.label}</dt>
            <dd className="font-mono text-2xl tabular-nums text-ink">{p.value}</dd>
          </div>
        ))}
      </dl>
      {view.readLine ? <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3">{view.readLine}, from DefiLlama</p> : null}
    </section>
  );
}

/// R2 key "result" (frame 41:2169): which offer costs less, then each offer's total and how it adds up.
function ComparisonAnswer({ view }: { view: ComparisonAnswerView }) {
  return (
    <section aria-labelledby="answer-heading" className="stage-print rounded-[20px] p-5" style={{ background: "var(--r2-ok-surface)" }}>
      <h2 id="answer-heading" className="text-[22px] font-bold leading-[28px] text-[color:var(--r2-ok)]">{view.answer}</h2>
      <p className="mt-2 text-[15px] leading-[22px] text-ink">{view.basis}</p>
      <ul className="mt-4 border-t border-[color:var(--r2-edge)] pt-2">
        {view.offers.map((o) => (
          <li key={o.seller} className="py-2.5">
            <p className="flex items-baseline justify-between gap-4">
              <span className="break-words text-[17px] font-bold text-ink">{o.seller}</span>
              <span className="r2-num text-right text-[17px] font-bold text-ink">{o.total}</span>
            </p>
            {o.breakdown ? <p className="mt-0.5 break-words text-[14px] leading-[20px] text-ink">{o.breakdown}</p> : null}
          </li>
        ))}
      </ul>
      {view.assumptions.length > 0 ? (
        <ul className="mt-3 grid gap-1 border-t border-[color:var(--r2-edge)] pt-3">
          {view.assumptions.map((a) => <li key={a} className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{a}</li>)}
        </ul>
      ) : null}
    </section>
  );
}

function RoutedAnswer({ view }: { view: AnswerView }) {
  if (view.kind === "comparison") return <ComparisonAnswer view={view} />;
  if (view.kind === "rules") return <RulesAnswer view={view} />;
  if (view.kind === "watch") return <WatchAnswer view={view} />;
  if (view.kind === "scout") return <ScoutAnswer view={view} />;
  if (view.kind === "forecast") return <ForecastAnswer view={view} />;
  if (view.kind === "image") return <ImageAnswer view={view} />;
  if (view.kind === "prices") return <PricesAnswer view={view} />;
  return (
    <section aria-labelledby="answer-heading" className="stage-print border border-[color:var(--hairline-strong)] bg-canvas-2 p-5 sm:p-7">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink"><span aria-hidden className="inline-block size-2 bg-[color:var(--ok)]" />Delivered</p>
      <h2 id="answer-heading" className="mt-3 text-3xl font-medium leading-tight tracking-[-.03em] text-ink sm:text-4xl">The answer</h2>
      {view.kind === "text" ? (
        <pre className="mt-5 max-h-[28rem] overflow-auto whitespace-pre-wrap break-words font-mono text-[12px] leading-6 text-ink">{view.text}</pre>
      ) : (
        <dl className="mt-5 divide-y divide-[color:var(--hairline)] border-y border-[color:var(--hairline)]">
          {view.rows.map((r) => (
            <div key={r.label} className="grid gap-1 py-2.5 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] sm:gap-4">
              <dt className="break-words font-mono text-[11px] text-ink-3">{r.label}</dt>
              <dd className="break-words font-mono text-[12px] text-ink">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/// Shown above an answer that holds text reading like instructions, or hidden text.
function AnswerWarning({ warning }: { warning: NonNullable<LiveView["warning"]> }) {
  return (
    <section role="alert" className="border border-[color:var(--warn)] bg-canvas-2 p-5 sm:p-6">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink"><span aria-hidden className="inline-block size-2 bg-[color:var(--warn)]" />Read with care</p>
      <p className="mt-3 text-sm leading-6 text-ink">{warning.message}</p>
      <ul className="mt-3 space-y-2">
        {warning.found.map((f) => (
          <li key={f.kind} className="text-sm leading-6 text-ink-2"><span className="text-ink">{f.label}:</span> <span className="break-words font-mono text-[12px]">{f.excerpt}</span></li>
        ))}
      </ul>
    </section>
  );
}

/// One job, shown the same way in the app, the receipt and the approval page. The receipt lists the
/// payments itself and is one column, so it leaves the payments panel out.
export function RunView({ live, receipt = false }: { live: LiveView; receipt?: boolean }) {
  const forecaster = live.receipt?.children[0]?.label ?? live.answer?.forecaster.name ?? "Forecaster";
  const routed = !live.answer && live.phase === "answered" ? answerView(live.result) : null;
  return (
    <div className={`grid gap-6 ${receipt ? "" : "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"}`}>
      <div className="grid min-w-0 content-start gap-6">
        {live.warning ? <AnswerWarning warning={live.warning} /> : null}
        {live.answer ? <ProbabilityDuel answer={live.answer} /> : null}
        {routed ? <RoutedAnswer view={routed} /> : null}
        {live.phase === "refunded" ? <Notice tone="attention" eyebrow="Refunded" title="No answer this time" body={`${failureText(live.failure)} Your payment was refunded; the refund is listed under Payments.`} /> : null}
        {live.phase === "failed" ? <Notice tone="error" eyebrow="Not delivered" title="The job did not finish" body={failureText(live.failure)} /> : null}
        {live.phase === "quoted" ? <Notice tone="attention" eyebrow="Nothing was charged" title="This quote was not paid" body="Nothing was charged. Ask again for a fresh price." /> : null}
        {!isTerminal(live.phase) ? (
          <Notice tone={live.phase === "paying" ? "attention" : "waiting"} eyebrow={live.phase === "paying" ? "No action needed" : "Working"} {...workingNotice(live.phase === "paying" ? "paying" : "working", live.receipt)} />
        ) : null}
        {live.haggle.length > 0 ? <HaggleTape steps={live.haggle} seller={forecaster} /> : null}
      </div>
      <div className="grid min-w-0 content-start gap-6">
        {receipt ? null : <MoneyFlow receipt={live.receipt} unit={unitFor(live.network)} />}
        {/* A job with no steps to show (a direct hire) does not need an empty steps panel once it is done. */}
        {live.events.length > 0 || !isTerminal(live.phase) ? <LedgerTape rows={ledgerRows(live.events, live.startedAt)} working={!isTerminal(live.phase)} /> : null}
      </div>
    </div>
  );
}
