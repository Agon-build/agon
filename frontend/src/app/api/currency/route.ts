import { NextResponse } from "next/server";

import { currencyOfCountry, DOLLARS, isCurrency, rateFrom } from "@/lib/agon/currency";

/// The rates are published once a day and need no key. The source allows showing converted prices
/// with a credit (RateCredit) but not passing its table on, so one currency leaves here at a time.
const SOURCE = "https://open.er-api.com/v6/latest/USD";

/// The reader's currency and its rate: the one asked for, else the one of the country the request
/// came from. `rate` is null when there is nothing safe to show, and the pages then stay in dollars.
export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams.get("currency");
  const currency = isCurrency(asked) ? asked : currencyOfCountry(request.headers.get("x-vercel-ip-country"));
  const reply = (rate: ReturnType<typeof rateFrom>) =>
    // Private: the answer depends on who asks, so no shared cache may keep it.
    NextResponse.json({ currency, rate }, { headers: { "Cache-Control": "private, no-store" } });
  if (!currency) return reply(null);
  if (currency === "USD") return reply(DOLLARS);
  try {
    const res = await fetch(SOURCE, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) });
    return reply(res.ok ? rateFrom(await res.json(), currency) : null);
  } catch {
    return reply(null);
  }
}
