"use client";
import { useMoney } from "@/hooks/useMoney";
import type { flattenPayments } from "@/lib/agon/stage-view";
import { StatusMark } from "./StatusMark";
import { TxLink } from "./TxLink";

/// One row per payment: what it was for, who paid whom, the amount, its state and its Arc transaction.
export function PaymentList({ rows, unit, empty }: { rows: ReturnType<typeof flattenPayments>; unit: string; empty: string }) {
  const { show } = useMoney();
  if (rows.length === 0) return <p className="py-4 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{empty}</p>;
  return (
    <ul className="divide-y divide-[color:var(--r2-edge)]">
      {rows.map((r) => (
        <li key={r.key} className="stage-print py-4">
          <div className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 break-words text-[16px] font-semibold leading-[22px] text-ink">{r.what}</span>
            <span className="r2-num shrink-0 text-[15px] font-medium text-ink">{show(r.amount)} {unit}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-4">
            <span className="min-w-0 break-words text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{r.from} to {r.to}</span>
            <span className="flex items-center gap-4"><StatusMark status={r.status} label={r.statusLabel} /><TxLink url={r.txUrl} /></span>
          </div>
        </li>
      ))}
    </ul>
  );
}
