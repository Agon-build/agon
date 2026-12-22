import { R2Section } from "@/components/r2/ui";
import type { StageAnswer } from "@/lib/agon/stage-types";
import { compareProbability } from "@/lib/agon/stage-view";

/// A forecast beside the price traders pay: what it means in words, both figures, then the reasons.
export function ProbabilityDuel({ answer, readLine = null }: { answer: StageAnswer; readLine?: string | null }) {
  const c = compareProbability(answer);
  const small = "text-[13px] leading-[18px]";
  return (
    <div>
      <section aria-labelledby="answer-heading" className="stage-print rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-5">
        <h2 id="answer-heading" className="break-words text-[22px] font-bold leading-[28px] text-[color:var(--r2-evidence)]">{c.verdict}</h2>
        {answer.marketQuestion ? <p className="mt-2 break-words text-[15px] leading-[22px] text-ink">{answer.marketQuestion}</p> : null}
        <dl className="mt-5 grid grid-cols-2 gap-4">
          <div>
            <dt className={`${small} text-ink`}>Agon&apos;s forecast</dt>
            <dd className="r2-num mt-1 text-[48px] font-bold leading-[52px] text-ink">{c.agonPct}%</dd>
          </div>
          <div>
            <dt className={`${small} text-ink`}>Polymarket price</dt>
            {c.marketPct === null
              ? <dd className="mt-1 text-[17px] font-medium leading-[52px] text-ink">No price</dd>
              : <dd className="r2-num mt-1 text-[48px] font-medium leading-[52px] text-[color:var(--r2-muted)]">{c.marketPct}%</dd>}
          </div>
        </dl>
        <div aria-hidden className="mx-1 mt-4 h-6">
          <div className="relative h-full">
            <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[color:var(--r2-edge)]" />
            {c.marketPct !== null ? <span className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--r2-muted)]" style={{ left: `${c.marketPct}%` }} /> : null}
            <span className="absolute top-1/2 h-6 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--r2-evidence)]" style={{ left: `${c.agonPct}%` }} />
          </div>
        </div>
        <p className="mt-3 text-[15px] leading-[22px] text-ink">{c.sentence}</p>
      </section>
      {answer.reasons.length > 0 ? (
        <R2Section id="why-heading" title="Why">
          <ol className="grid grid-cols-[minmax(0,1fr)] list-decimal gap-3 pl-5 text-[15px] leading-[22px] text-ink marker:text-[color:var(--r2-muted)]">
            {answer.reasons.map((r, i) => <li key={i} className="break-words pl-1">{r}</li>)}
          </ol>
        </R2Section>
      ) : null}
      <p className={`mt-6 ${small} text-[color:var(--r2-muted)]`}>Forecast by {answer.forecaster.name}. {answer.forecaster.reason}.{readLine ? ` ${readLine}.` : ""}</p>
      <p className={`mt-1 ${small} text-[color:var(--r2-muted)]`}>A forecast, not financial advice.</p>
    </div>
  );
}
