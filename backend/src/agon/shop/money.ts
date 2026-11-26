/// Prices are kept in US cents. What a buyer sees in their own currency is
/// worked out here and never changes what is charged.

export type Rate = { currency: string; perUsd: number; readAt: Date };

export type ShownAmount =
  | { kind: "local"; amount: number; currency: string; rateLine: string }
  | { kind: "usd"; amount: number; note: string };

/// A rate older than this shows prices in dollars instead.
export const RATE_MAX_AGE_MS = 48 * 3_600_000;
export const USD_NOTE = "Prices in US dollars until today's rate is in.";

const thousands = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function rateLine(rate: Rate): string {
  return `1 USD = ${thousands.format(rate.perUsd)} ${rate.currency}, rate of ${shortDate.format(rate.readAt)}`;
}

export function usableRate(rate: Rate | null, now: Date): rate is Rate {
  if (!rate) return false;
  if (!Number.isFinite(rate.perUsd) || rate.perUsd <= 0) return false;
  return now.getTime() - rate.readAt.getTime() <= RATE_MAX_AGE_MS;
}

export function localAmount(usdCents: number, rate: Rate | null, now: Date): ShownAmount {
  if (!usableRate(rate, now)) return { kind: "usd", amount: usdCents / 100, note: USD_NOTE };
  // Whole units, half up. Work in thousandths to keep 1.5 from drifting below 1.5.
  const exact = (usdCents * rate.perUsd) / 100;
  const amount = Math.floor(Math.round(exact * 1000) / 1000 + 0.5);
  return { kind: "local", amount, currency: rate.currency, rateLine: rateLine(rate) };
}

/// One cent is 10,000 base units of a 6-decimal USDC.
export function usdCentsToBaseUnits(usdCents: number): bigint {
  if (!Number.isInteger(usdCents) || usdCents < 0) throw new Error(`invalid cents: ${usdCents}`);
  return BigInt(usdCents) * 10_000n;
}

export function baseUnitsToUsdCents(baseUnits: bigint): number {
  return Number(baseUnits / 10_000n);
}
