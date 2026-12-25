"use client";
import { useMoney } from "@/hooks/useMoney";
import { MAX_PRICES } from "@/lib/agon/hire-panel";

/// The most one hire may cost, fee included. An empty value means no limit.
export function LimitSelect({ value, disabled, onChange }: { value: string; disabled?: boolean; onChange: (max: string) => void }) {
  const { show } = useMoney();
  return (
    <label className="flex items-center gap-2 text-[13px] text-[color:var(--r2-muted)]">
      Most I&apos;ll pay
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="r2-num min-h-11 rounded-[12px] border border-[color:var(--r2-stroke)] bg-[color:var(--r2-surface)] px-2 text-[13px] text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
        {MAX_PRICES.map(([v, label]) => <option key={label} value={v}>{v ? show(v) : label}</option>)}
      </select>
    </label>
  );
}
