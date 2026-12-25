"use client";
import { useMoney } from "@/hooks/useMoney";
import type { LedgerRow } from "@/lib/agon/stage-view";
import { moneySegments } from "@/lib/agon/stage-view";
import { KindMark } from "./StatusMark";

export function LedgerTape({ rows, working }: { rows: LedgerRow[]; working: boolean }) {
  const { show } = useMoney();
  return (
    <section aria-labelledby="ledger-heading" className="rounded-[20px] bg-[color:var(--r2-soft)] px-5 pb-3 pt-5">
      <div className="flex items-baseline justify-between gap-4">
        <h3 id="ledger-heading" className="text-[17px] font-semibold leading-[24px] text-ink">What the agents did</h3>
        {rows.length > 0 ? <span className="r2-num text-[13px] text-[color:var(--r2-muted)]">{rows.length} {rows.length === 1 ? "step" : "steps"}</span> : null}
      </div>
      {rows.length === 0 ? (
        <p className="py-4 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{working ? "Waiting for the first step." : "No steps recorded."}</p>
      ) : (
        <ol aria-live="polite" className="mt-1 divide-y divide-[color:var(--r2-edge)]">
          {rows.map((row) => (
            <li key={row.key} className="stage-print flex items-start gap-3 py-3">
              <KindMark kind={row.kind} />
              <p className="min-w-0 flex-1 break-words text-[15px] leading-[22px] text-ink">
                {moneySegments(row.text).map((s, i) => (s.money ? <span key={i} className="r2-num whitespace-nowrap font-medium">{show(s.text)}</span> : <span key={i}>{s.text}</span>))}
              </p>
              <span className="r2-num shrink-0 text-[13px] leading-[22px] text-[color:var(--r2-muted)]">{row.offset}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
