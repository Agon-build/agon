"use client";

import Link from "next/link";

import { useConverted } from "@/hooks/useMoney";
import { currencyName } from "@/lib/agon/currency";

const LINK = "inline-flex min-h-11 items-center text-[color:var(--r2-muted)] hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";

/// Under every page with converted prices: which currency they are in, where to change it, and the
/// credit the rate source asks for.
export function RateCredit() {
  const rate = useConverted();
  if (!rate) return null;
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-4 bg-canvas px-[22px] pb-24 pt-2 text-[13px] leading-[18px] text-[color:var(--r2-muted)] xl:pb-6">
      <Link href="/account#currency" className={LINK}>Prices in {currencyName(rate.currency)}</Link>
      <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className={LINK}>Rates By Exchange Rate API</a>
    </p>
  );
}
