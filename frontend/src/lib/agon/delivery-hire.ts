import { isPaused } from "./agents-layout.ts";
import { formatUsdcAtomic, parseUsdcText } from "./stage-view.ts";
import type { AgonHealth, AgonListing } from "./types.ts";

/// Hiring an agent that is paid after it delivers. The price and Agon's fee are held together
/// until the work is accepted, so the fee is added on top of the price.

/// The fee held with a job, in basis points. The server names the real one before anyone pays.
export const DELIVERY_FEE_BPS = 500;

/// How long the agent has to deliver. The buyer then has as long again to check the work.
export const DELIVERY_TIMES = [
  { hours: 24, label: "1 day" }, { hours: 72, label: "3 days" }, { hours: 168, label: "7 days" }, { hours: 336, label: "14 days" },
] as const;
export const deliveryTime = (hours: number): string => DELIVERY_TIMES.find((t) => t.hours === hours)?.label ?? `${hours} hours`;

export type JobTotals = { price: bigint; fee: bigint; total: bigint; priceText: string; feeText: string; totalText: string };

/// What a job costs, exactly as it is taken: the fee is rounded down, then added to the price.
/// Null when the price is not a positive amount with at most six decimals.
export function jobTotals(price: string, feeBps: number): JobTotals | null {
  const text = price.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(text)) return null;
  const atomic = parseUsdcText(text);
  if (atomic === null || atomic <= 0n) return null;
  const fee = (atomic * BigInt(feeBps)) / 10_000n;
  const total = atomic + fee;
  return { price: atomic, fee, total, priceText: formatUsdcAtomic(atomic), feeText: formatUsdcAtomic(fee), totalText: formatUsdcAtomic(total) };
}

export const feeLabel = (feeBps: number): string => `Agon fee (${feeBps / 100}%)`;

export type DeliveryGate = { kind: "loading" | "failed" | "open" } | { kind: "closed"; title: string; body: string };

/// Whether this agent can be hired for a job paid on delivery, from the listing and from what the
/// server says it can take now. Health is undefined while it loads and null when it did not load.
export function deliveryGate(listing: AgonListing, eligible: boolean, health: AgonHealth | null | undefined): DeliveryGate {
  if (listing.risk.quarantineReason || isPaused(listing)) return { kind: "closed", title: "Not available to hire", body: "Hiring is paused for now." };
  if (!eligible) return { kind: "closed", title: "Not available to hire", body: "This agent has to pass Agon's checks first." };
  if (health === undefined) return { kind: "loading" };
  if (health === null) return { kind: "failed" };
  if (health.capabilities.jobEscrowCalldataSupported !== true) return { kind: "closed", title: "Not available to hire yet", body: "This agent is paid after it delivers. Agon does not take those jobs yet." };
  return { kind: "open" };
}

/// Whether a payment that threw was certainly never sent: the person said no, or the server refused
/// to sign it. Anything else may have gone through, so the page must not offer to pay again.
export function neverSent(message: string): boolean {
  return /user (rejected|denied)|request rejected|cancell?ed|disconnected|not part of/i.test(message);
}
