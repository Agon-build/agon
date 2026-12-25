"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";

import { about, exactLine, money, moneyInText, moneyLines, type Rate } from "@/lib/agon/currency";
import { currencyStore, FIRST } from "@/lib/agon/currency-store";

// A browser that blocks storage still gets the country's currency; only the choice is not kept.
const store = currencyStore({
  read: (key) => { try { return window.localStorage.getItem(key); } catch { return null; } },
  write: (key, value) => { try { if (value === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value); } catch { /* not kept */ } },
  get: async (currency) => {
    const res = await fetch(`/api/currency${currency ? `?currency=${currency}` : ""}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`currency ${res.status}`);
    return res.json();
  },
  languages: () => navigator.languages ?? [navigator.language],
  now: Date.now,
});

let shown = 0;
const watchers = new Set<() => void>();
const count = (by: number) => { shown += by; watchers.forEach((w) => w()); };

export function useCurrency() {
  const state = useSyncExternalStore(store.subscribe, store.get, () => FIRST);
  return { ...state, choose: store.choose };
}

/// True while a converted price is on the page, so the rate source is credited there and nowhere else.
export function useConverted(): Rate | null {
  const { rate } = useSyncExternalStore(store.subscribe, store.get, () => FIRST);
  const any = useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, () => shown > 0, () => false);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (store.isKey(e.key)) void store.again(true); };
    const onView = () => { if (document.visibilityState === "visible") void store.again(); };
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onView);
    return () => { window.removeEventListener("storage", onStorage); document.removeEventListener("visibilitychange", onView); };
  }, []);
  return any && rate.currency !== "USD" ? rate : null;
}

/// Every price on the site goes through this. Amounts stay in dollars; only the reading changes.
export function useMoney() {
  const { rate } = useSyncExternalStore(store.subscribe, store.get, () => FIRST);
  useEffect(() => { count(1); return () => count(-1); }, []);
  return useMemo(() => ({
    rate,
    show: (usd: string | number | null | undefined) => money(usd, rate),
    lines: (parts: readonly (string | number | null | undefined)[], total: string | number | null | undefined) => moneyLines(parts, total, rate),
    exact: (lead: string, usd: string | number | null | undefined) => exactLine(lead, usd, rate),
    about: (usd: string | number | null | undefined) => about(usd, rate),
    inText: (text: string) => moneyInText(text, rate),
  }), [rate]);
}
