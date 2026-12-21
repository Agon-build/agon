/// Quote compare: reads two or more offers for the same goods and says which costs less in
/// total, with the arithmetic shown. A model only reads the offers into numbers; every total,
/// the difference and the answer are worked out here, exactly, in fixed decimals, so the
/// answer can be checked against the offers the buyer sent.

import { z } from "zod";

import type { ModelCaller } from "../../playground/seasons/house-agents.ts";

/// Decimal places kept in every amount. Prices beyond this are refused, never rounded.
const SCALE = 4;
const UNIT = 10n ** BigInt(SCALE);
const MAX_OFFERS = 6;

export type QuoteOffer = {
  seller: string;
  /** Price per item, as written ("450", "1,500.50"); null when the offer gives only a total. */
  unitPrice: string | null;
  /** How many items this offer is for, when it says so. */
  quantity: number | null;
  /** Delivery charge as written; "0" when the offer says delivery is free; null when it does not say. */
  delivery: string | null;
  /** The offer's own total, when it gives one and no unit price. */
  total: string | null;
  /** Currency code the offer is in, when it says so. */
  currency: string | null;
};
export type QuoteReading = { item: string | null; quantity: number | null; currency: string | null; offers: QuoteOffer[] };

export type QuoteRefusal = "not_enough_offers" | "unreadable_offers" | "needs_currency" | "mixed_currencies" | "needs_quantity" | "price_too_precise";
export type QuoteLine = { seller: string; total: string; breakdown: string };
export type QuoteAnswer = {
  answer: string;
  basis: string;
  currency: string;
  quantity: number | null;
  cheapest: string[];
  difference: string | null;
  offers: QuoteLine[];
  assumptions: string[];
};

export const QUOTE_REFUSAL_MESSAGES: Readonly<Record<QuoteRefusal, string>> = {
  not_enough_offers: "Send at least two offers to compare.",
  unreadable_offers: "The prices in these offers could not be read. Write each offer with its price.",
  needs_currency: "Which currency are the prices in? Send it as a three-letter code, such as NGN.",
  mixed_currencies: "The offers are in different currencies. Send them in one currency.",
  needs_quantity: "How many items are you buying? Send the quantity.",
  price_too_precise: "A price has more than four decimal places.",
};

/// A written amount as a fixed decimal, or null. Accepts "1,500", "1500.50", "NGN 450", "₦450".
export function parseAmount(written: string): bigint | null | "too_precise" {
  const cleaned = written.replace(/[^\d.,-]/g, "").replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  if (frac.length > SCALE) return "too_precise";
  return BigInt(whole!) * UNIT + BigInt((frac + "0".repeat(SCALE)).slice(0, SCALE));
}

/// A fixed decimal for people: thousands grouped, cents only when there are any.
export function formatAmount(currency: string, value: bigint): string {
  const whole = value / UNIT;
  const frac = value % UNIT;
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (frac === 0n) return `${currency} ${grouped}`;
  const digits = frac.toString().padStart(SCALE, "0").replace(/0+$/, "");
  return `${currency} ${grouped}.${digits.length < 2 ? digits.padEnd(2, "0") : digits}`;
}

const sameCurrency = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

/// Works out each offer's total and the answer. Pure and exact: the same reading always
/// gives the same answer. `asked` is what the buyer typed, which wins over the reading.
export function compareQuotes(reading: QuoteReading, asked: { currency?: string; quantity?: number }): { ok: true; value: QuoteAnswer } | { ok: false; code: QuoteRefusal } {
  const offers = reading.offers.filter((o) => o.seller.trim() !== "" && (o.unitPrice !== null || o.total !== null)).slice(0, MAX_OFFERS);
  if (offers.length < 2) return { ok: false, code: reading.offers.length >= 2 ? "unreadable_offers" : "not_enough_offers" };

  // Currency: the buyer's, else the one the offers agree on.
  let currency = asked.currency?.toUpperCase() ?? null;
  if (!currency) {
    const named = [...new Set(offers.map((o) => o.currency?.toUpperCase()).filter((c): c is string => !!c))];
    if (named.length > 1) return { ok: false, code: "mixed_currencies" };
    currency = named[0] ?? reading.currency?.toUpperCase() ?? null;
  } else if (offers.some((o) => o.currency && !sameCurrency(o.currency, currency!))) {
    return { ok: false, code: "mixed_currencies" };
  }
  if (!currency || !/^[A-Z]{3}$/.test(currency)) return { ok: false, code: "needs_currency" };

  // Quantity: the buyer's, else one the offers agree on. Only needed for offers priced per item.
  const perItem = offers.filter((o) => o.unitPrice !== null);
  let quantity: number | null = asked.quantity ?? null;
  if (quantity === null && perItem.length > 0) {
    const stated = [...new Set([...offers.map((o) => o.quantity), reading.quantity].filter((q): q is number => q !== null && q > 0))];
    if (stated.length !== 1) return { ok: false, code: "needs_quantity" };
    quantity = stated[0]!;
  }

  const assumptions: string[] = [];
  const lines: (QuoteLine & { value: bigint })[] = [];
  for (const o of offers) {
    const seller = o.seller.trim().slice(0, 80);
    if (o.unitPrice !== null) {
      const unit = parseAmount(o.unitPrice);
      if (unit === "too_precise") return { ok: false, code: "price_too_precise" };
      if (unit === null) return { ok: false, code: "unreadable_offers" };
      const items = `${formatAmount(currency, unit)} × ${quantity}`;
      let delivery = 0n;
      let breakdown: string;
      if (o.delivery === null) {
        assumptions.push(`${seller} did not mention delivery, so none is counted.`);
        breakdown = `${items}, delivery not stated`;
      } else {
        const d = parseAmount(o.delivery);
        if (d === "too_precise") return { ok: false, code: "price_too_precise" };
        if (d === null) return { ok: false, code: "unreadable_offers" };
        delivery = d;
        breakdown = d === 0n ? `${items} with free delivery` : `${items} and ${formatAmount(currency, d)} delivery`;
      }
      const value = unit * BigInt(quantity!) + delivery;
      lines.push({ seller, value, total: formatAmount(currency, value), breakdown });
    } else {
      const total = parseAmount(o.total!);
      if (total === "too_precise") return { ok: false, code: "price_too_precise" };
      if (total === null) return { ok: false, code: "unreadable_offers" };
      if (o.quantity !== null && quantity !== null && o.quantity !== quantity) assumptions.push(`${seller}'s total is for ${o.quantity}, not ${quantity}.`);
      lines.push({ seller, value: total, total: formatAmount(currency, total), breakdown: "Total as quoted" });
    }
  }

  const sorted = [...lines].sort((a, b) => (a.value < b.value ? -1 : a.value > b.value ? 1 : 0));
  const best = sorted[0]!.value;
  const cheapest = sorted.filter((l) => l.value === best).map((l) => l.seller);
  const next = sorted.find((l) => l.value > best) ?? null;
  const difference = next ? next.value - best : null;
  const names = (list: string[]) => (list.length <= 2 ? list.join(" and ") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
  const answer = difference === null
    ? `${names(cheapest)} cost the same.`
    : cheapest.length > 1
      ? `${names(cheapest)} cost the same, ${formatAmount(currency, difference)} less than ${next!.seller}.`
      : lines.length === 2
        ? `${cheapest[0]} costs ${formatAmount(currency, difference)} less.`
        : `${cheapest[0]} costs least, ${formatAmount(currency, difference)} less than ${next!.seller}.`;
  const deliveryKnown = offers.every((o) => o.unitPrice === null || o.delivery !== null);
  const what = quantity !== null ? `For ${quantity}${reading.item ? ` ${reading.item.slice(0, 40)}` : ""}` : "For the totals as quoted";
  const basis = `${what}, ${deliveryKnown ? "including delivery" : "delivery counted where stated"}`;

  return {
    ok: true,
    value: { answer, basis, currency, quantity, cheapest, difference: difference === null ? null : formatAmount(currency, difference), offers: lines.map(({ seller, total, breakdown }) => ({ seller, total, breakdown })), assumptions },
  };
}

const SYSTEM = `You read price quotes. Reply with JSON only, no prose, in exactly this shape:
{"item": string or null, "quantity": number or null, "currency": string or null,
 "offers": [{"seller": string, "unitPrice": string or null, "quantity": number or null, "delivery": string or null, "total": string or null, "currency": string or null}]}
Rules: one entry per seller. Copy numbers as written, without currency symbols. unitPrice is the price of one item.
delivery is "0" when the offer says delivery is free, the charge when it names one, and null when it does not mention delivery.
total only when the offer gives a total and no price per item. currency is a three-letter code (₦ or naira is NGN, KSh is KES, GH₵ is GHS, $ alone is USD).
Never work out totals. Never invent a number the text does not contain.`;

const offer = z.object({
  seller: z.string().max(200),
  unitPrice: z.string().max(40).nullable(),
  quantity: z.number().int().positive().max(1_000_000_000).nullable(),
  delivery: z.string().max(40).nullable(),
  total: z.string().max(40).nullable(),
  currency: z.string().max(8).nullable(),
});
const reading = z.object({
  item: z.string().max(80).nullable(),
  quantity: z.number().int().positive().max(1_000_000_000).nullable(),
  currency: z.string().max(8).nullable(),
  offers: z.array(offer).max(12),
});

/// The model's reply as a reading, or null when it is not one.
export function readingFromReply(text: string): QuoteReading | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = reading.safeParse(JSON.parse(text.slice(start, end + 1)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type ReadQuotes = (offers: string) => Promise<QuoteReading | null>;

export function createReadQuotes(callModel: ModelCaller, model: string): ReadQuotes {
  return async (offers) => {
    const reply = await callModel({ model, systemPrompt: SYSTEM, userPrompt: `Offers:\n${offers.slice(0, 4000)}`, maxTokens: 700, temperature: 0 }).catch(() => null);
    return reply ? readingFromReply(reply.text) : null;
  };
}
