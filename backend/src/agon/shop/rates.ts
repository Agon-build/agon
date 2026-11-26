/// Exchange rates for showing prices in the buyer's currency.
///
/// Source: ExchangeRate-API open access (checked 2026-11-26 at
/// https://www.exchangerate-api.com/docs/free): no key, updated once a day,
/// caching and commercial conversion allowed, attribution required ("Rates By
/// Exchange Rate API" with a link), no redistribution of the data, and one read
/// an hour is inside its rate limit.

import { CURRENCIES } from "./countries.ts";
import type { Rate } from "./money.ts";
import type { ShopStore } from "./store.ts";

export const RATE_SOURCE_URL = "https://open.er-api.com/v6/latest/USD";
export const RATE_ATTRIBUTION = { text: "Rates By Exchange Rate API", href: "https://www.exchangerate-api.com" } as const;
const READ_EVERY_MS = 60 * 60_000;

export type RateKeeper = {
  rateFor(currency: string): Promise<Rate | null>;
  refresh(): Promise<"saved" | "kept" | "failed">;
};

export function createRateKeeper(opts: { store: ShopStore; fetch: typeof fetch; now: () => Date; sourceUrl: string }): RateKeeper {
  let lastReadAt: number | null = null;

  async function read(): Promise<Rate[] | null> {
    let res: Response;
    try {
      res = await opts.fetch(opts.sourceUrl, { signal: AbortSignal.timeout(10_000) });
    } catch {
      return null;
    }
    if (!res.ok) return null;
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return null;
    }
    const b = body as { result?: unknown; time_last_update_unix?: unknown; rates?: Record<string, unknown> };
    if (b.result !== "success" || typeof b.time_last_update_unix !== "number" || !b.rates || typeof b.rates !== "object") return null;
    const readAt = new Date(b.time_last_update_unix * 1000);
    const out: Rate[] = [];
    for (const currency of CURRENCIES) {
      const v = b.rates[currency];
      if (typeof v === "number" && Number.isFinite(v) && v > 0) out.push({ currency, perUsd: v, readAt });
    }
    return out;
  }

  return {
    async rateFor(currency) {
      if (!(CURRENCIES as readonly string[]).includes(currency)) return null;
      return opts.store.latestRate(currency);
    },
    async refresh() {
      const now = opts.now().getTime();
      if (lastReadAt !== null && now - lastReadAt < READ_EVERY_MS) return "kept";
      lastReadAt = now;
      const rates = await read();
      if (!rates || rates.length === 0) return "failed";
      for (const r of rates) await opts.store.saveRate(r);
      return "saved";
    },
  };
}
