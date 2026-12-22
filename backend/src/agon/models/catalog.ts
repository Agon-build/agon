/// What Agon sells: one model from one provider, with a dated rate card. A card
/// past its expiry, or a model with no card, is unavailable. There is no
/// fallback to another model's price.

import type { StageAlert } from "../stage/monitor.ts";
import type { Rates } from "./price.ts";

export const REPLY_LIMITS = [150, 300, 600] as const;
export const MODEL_ID = "claude-haiku-5-5";

export type Offer = {
  model: string; name: string; creator: string; provider: string; region: string; retention: string; training: string;
  rates: Rates; rateVersion: string; checkedOn: string; expiresAt: Date;
};

/// Rates from platform.claude.com/docs/en/about-claude/pricing (prompts up to
/// 100,000 tokens). To renew: read that page again, then change the version,
/// the date and the expiry together.
export const OFFERS: readonly Offer[] = [
  {
    model: MODEL_ID, name: "Claude Haiku 5.5", creator: "Anthropic", provider: "Anthropic",
    region: "Any region Anthropic uses",
    retention: "Deleted within 30 days, with some exceptions",
    training: "Not used for training",
    rates: { inputPerM: 100_000n, outputPerM: 500_000n },
    rateVersion: "anthropic-2026-12-22", checkedOn: "2026-12-22", expiresAt: new Date("2027-01-21T00:00:00Z"),
  },
];

const WARN_MS = 7 * 24 * 60 * 60_000;

export function offerFor(model: string, now: Date): { ok: true; offer: Offer } | { ok: false; code: "unknown_model" | "rate_expired" } {
  const offer = OFFERS.find((o) => o.model === model);
  if (!offer) return { ok: false, code: "unknown_model" };
  return now >= offer.expiresAt ? { ok: false, code: "rate_expired" } : { ok: true, offer };
}

export function rateCardAlerts(now: Date): StageAlert[] {
  return OFFERS.filter((o) => o.expiresAt.getTime() - now.getTime() <= WARN_MS).map((o) => {
    const day = o.expiresAt.toISOString().slice(0, 10);
    const over = now >= o.expiresAt;
    return {
      fingerprint: `models:rate-card:${o.model}`, severity: over ? "critical" : "warning",
      title: over ? `${o.name} prices expired` : `${o.name} prices expire soon`,
      body: `The rate card ${o.rateVersion} ${over ? "expired" : "expires"} on ${day}. Check the provider's price page and renew it in models/catalog.ts. The model is off sale after that date.`,
    };
  });
}
