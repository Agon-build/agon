"use client";

import { useState } from "react";

import { R2Notice } from "@/components/r2/ui";
import { useCurrency, useMoney } from "@/hooks/useMoney";
import { COMMON_CURRENCIES, currencyName, findCurrencies, rateLine } from "@/lib/agon/currency";

/// Account, Currency: follow the country, US dollars, or any other currency. Only the way prices
/// read changes; nothing is exchanged.
export function CurrencyChoice({ headingId }: { headingId: string }) {
  const { choice, wanted, status, choose } = useCurrency();
  const { rate } = useMoney();
  const [typed, setTyped] = useState("");
  const other = choice !== null && choice !== "USD" && !(COMMON_CURRENCIES as readonly string[]).includes(choice) ? [choice] : [];
  const found = typed.trim() ? findCurrencies(typed) : [...other, ...COMMON_CURRENCIES];
  const own = choice === null && wanted ? currencyName(wanted) : null;
  return (
    <>
      {status === "failed" ? (
        <div className="mb-4"><R2Notice tone="attention" title="No fresh rate right now" role="status">Prices show in US dollars until there is one.</R2Notice></div>
      ) : null}
      {status !== "failed" ? <p role="status" className="min-h-[22px] text-[15px] leading-[22px] text-ink">{status === "loading" ? "Getting the rate" : rateLine(rate) ?? "Prices show in US dollars."}</p> : null}
      <div role="radiogroup" aria-labelledby={headingId} className="mt-2">
        <Option label="Automatic" detail={own ? `${own}, from where you are` : "From where you are"} selected={choice === null} onPick={() => void choose(null)} />
        <Option label="US dollar" detail="USD" selected={choice === "USD"} onPick={() => void choose("USD")} />
        <label className="my-4 block rounded-[16px] bg-[color:var(--r2-soft)] px-4 focus-within:ring-2 focus-within:ring-[color:var(--r2-action)]">
          <span className="sr-only">Find a currency</span>
          <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Find a currency" autoComplete="off" className="min-h-14 w-full min-w-0 bg-transparent text-[16px] text-ink placeholder:text-[color:var(--r2-muted)] focus:outline-none" />
        </label>
        {found.map((code) => <Option key={code} label={currencyName(code)} detail={code} selected={choice === code} onPick={() => void choose(code)} />)}
        {found.length === 0 ? <p role="status" className="py-4 text-[15px] text-[color:var(--r2-muted)]">No currency by that name.</p> : null}
      </div>
      <p className="mt-6 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Payments are made in dollars. The exact amount shows before you pay.</p>
    </>
  );
}

function Option({ label, detail, selected, onPick }: { label: string; detail: string; selected: boolean; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onPick}
      className="r2-press flex min-h-[64px] w-full items-center gap-4 border-b border-[color:var(--r2-edge)] py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[16px] font-semibold leading-[22px] text-ink">{label}</span>
        <span className="block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{detail}</span>
      </span>
      {selected ? <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-[color:var(--r2-ok)]" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg> : null}
    </button>
  );
}
