"use client";
import { useMoney } from "@/hooks/useMoney";
import type { BargainStep } from "@/lib/agon/stage-types";
import { haggleRows, haggleSummary } from "@/lib/agon/stage-view";

/// The price talk between the lead agent and the forecaster, one move per row.
export function HaggleTape({ steps, seller }: { steps: BargainStep[]; seller: string }) {
  const { show } = useMoney();
  const rows = haggleRows(steps, seller);
  const summary = haggleSummary(steps);
  return (
    <section aria-labelledby="haggle-heading" className="rounded-[20px] bg-[color:var(--r2-soft)] px-5 pb-2 pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="haggle-heading" className="text-[17px] font-semibold leading-[24px] text-ink">The price talk</h3>
        {summary ? <span className="r2-num text-[13px] font-semibold text-[color:var(--r2-ok)]">{summary.percentOff}% under the ask</span> : null}
      </div>
      <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Agon's lead agent bargains with the forecaster before paying it. This comes out of the agents' budget, not your price.</p>
      <ol className="mt-2 divide-y divide-[color:var(--r2-edge)]">
        {rows.map((row) => (
          <li
            key={row.key}
            className="stage-print grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-3"
          >
            <span className={`min-w-0 break-words text-[15px] leading-[22px] ${row.side === "deal" ? "font-semibold text-ink" : row.side === "agon" ? "text-ink" : "text-[color:var(--r2-muted)]"}`}>{row.label}</span>
            {row.amount ? (
              <span className={`r2-num text-ink ${row.side === "deal" ? "text-[19px] font-bold" : "text-[15px] font-medium"}`}>
                {show(row.amount)}
              </span>
            ) : <span />}
          </li>
        ))}
      </ol>
    </section>
  );
}
