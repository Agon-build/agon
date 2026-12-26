import { DOLLARS, isCurrency, rateFrom, usableRate, type Rate } from "./currency.ts";

/// Published once a day, no key needed: the source the site uses. Its table is never passed on.
const SOURCE = "https://open.er-api.com/v6/latest/USD";
const READ_AGAIN_MS = 3_600_000;
const AFTER_FAILURE_MS = 5 * 60_000;

/// Reads the rate for one currency. Dollars when there is no fresh rate, so a message is never held up.
export function rateReader(deps: { fetchImpl?: typeof fetch; now?: () => Date } = {}): (currency: string | null) => Promise<Rate> {
  const now = deps.now ?? (() => new Date());
  let body: unknown = null;
  let next = 0;
  let reading: Promise<void> | null = null;

  async function read(): Promise<void> {
    try {
      const res = await (deps.fetchImpl ?? fetch)(SOURCE, { signal: AbortSignal.timeout(5000) });
      const got: unknown = res.ok ? await res.json() : null;
      const good = rateFrom(got, "USD") !== null;
      if (good) body = got;
      next = now().getTime() + (good ? READ_AGAIN_MS : AFTER_FAILURE_MS);
    } catch {
      next = now().getTime() + AFTER_FAILURE_MS;
    }
  }

  return async (currency) => {
    if (!isCurrency(currency) || currency === "USD") return DOLLARS;
    if (now().getTime() >= next) await (reading ??= read().finally(() => { reading = null; }));
    return usableRate(rateFrom(body, currency), now().getTime()) ?? DOLLARS;
  };
}
