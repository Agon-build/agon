/// Every word a shop buyer reads from the server: refusals, messages and emails.
/// Shop words only: never agent, wallet, USDC, chain, Arc, x402, escrow or listing.

import type { ShopServiceKey } from "./catalog.ts";
import type { ShopOrder } from "./store.ts";

export const TEST_MONEY_BANNER = "Test money. Nothing here is real yet.";
export const HELD_LINE = "Held until you accept. Back to you if the work is not delivered or you reject it.";

/// Words a buyer must never see in shop copy, matched as whole words.
export const BANNED_WORDS = ["agent", "agents", "wallet", "wallets", "usdc", "chain", "arc", "x402", "escrow", "listing", "listings"] as const;
export function bannedWordIn(text: string): string | null {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.find((w) => (BANNED_WORDS as readonly string[]).includes(w)) ?? null;
}

const REFUSALS: Record<string, string> = {
  not_available: "This service is not open for orders yet.",
  no_account: "Sign in to order.",
  no_country: "Pick your country first.",
  bad_file: "Photos must be PNG, JPEG, WebP or HEIC, up to 15 MB each, six at most.",
  not_found: "We could not find that order.",
  not_ready: "That step is not open on this order right now.",
  busy: "That order just changed. Refresh and try again.",
  second_change_is_new_order: "You have used your one change. Order again for more changes.",
  empty_note: "Say what you want changed.",
  note_too_long: "Keep your note under 1,000 characters.",
  over_limit: "This is above your spending limit. Raise it in Settings first.",
  insufficient_funds: "Your balance is too low for this. Add test money and try again.",
  insufficient_balance: "Your balance is too low for this. Add test money and try again.",
  frozen: "Spending is paused on your account. Turn it back on in Settings.",
  payments_off: "Ordering is paused for a moment. Try again soon.",
  provider_unreachable: "The service did not answer. Nothing was charged. Try again soon.",
  terms_changed: "The price changed. Look at the new price before you pay.",
  approve_failed: "We could not set your money aside. Nothing was charged.",
  create_failed: "We could not set your money aside. Nothing was charged.",
  job_not_found: "We could not confirm your payment yet. Check this order again in a minute.",
  accept_submission_failed: "We could not complete that just now. Try again.",
  reject_failed: "We could not record that just now. Try again.",
  already: "You already have your starting test money.",
  too_soon: "You can add more test money once a day.",
  ip_cap: "Too many new accounts from your network today. Try again tomorrow.",
  site_cap: "Test money is used up for today. More comes tomorrow.",
  treasury: "Test money is not available right now. Try again later.",
  no_email: "Confirm your email to get your starting test money.",
  bad_country: "We do not serve that country yet.",
  bad_request: "Something in that order was missing. Check it and try again.",
};
const FALLBACK = "Something went wrong. Nothing was charged. Try again.";

export function refusalText(code: string): string {
  return REFUSALS[code] ?? FALLBACK;
}
export const KNOWN_REFUSALS = Object.keys(REFUSALS);

export type NoticeKind = "received" | "sample_ready" | "started" | "delivered" | "accept_reminder" | "accepted" | "refunded" | "failed" | "rejected" | "not_paid";

const SERVICE_NAMES: Record<ShopServiceKey, string> = {
  "brand-video": "brand video",
  "product-photos": "product photos",
  "brand-kit": "logo and brand kit",
  "social-pack": "social posts pack",
  books: "books and invoices",
  "test-service": "test order",
};

const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hourCycle: "h23" });
const pick = (d: Date, t: string) => parts.formatToParts(d).find((p) => p.type === t)?.value ?? "";
/// "Sun 29 Nov 09:00 UTC"
const stamp = (d: Date) => `${pick(d, "weekday")} ${pick(d, "day")} ${pick(d, "month")} ${pick(d, "hour")}:${pick(d, "minute")} UTC`;
const when = (d: Date | null) => (d ? stamp(d) : "soon");

export function priceText(o: Pick<ShopOrder, "localAmount" | "currency" | "priceUsdCents">): string {
  if (o.localAmount !== null && o.currency) return `${new Intl.NumberFormat("en-US").format(o.localAmount)} ${o.currency}`;
  return `${(o.priceUsdCents / 100).toFixed(2)} USD`;
}

/// The bell and email message for one step of an order.
export function notice(o: ShopOrder, kind: NoticeKind, siteUrl: string): { title: string; body: string; href: string } {
  const name = SERVICE_NAMES[o.service];
  const href = `${siteUrl.replace(/\/$/, "")}/shop/jobs/${encodeURIComponent(o.id)}`;
  const price = priceText(o);
  const text: Record<NoticeKind, [string, string]> = {
    received: [`Order received: ${name}`, `We have your order for ${price}. We will tell you when there is something to look at.`],
    sample_ready: [`Your samples are ready`, `Pick the one you like for your ${name}. Your money is held only after you choose.`],
    started: [`Work has started`, `Your ${name} is being made. ${HELD_LINE}`],
    delivered: [`Your ${name} is ready`, `Look at it, then accept it, ask for one change, or reject it by ${when(o.reviewDeadline)}.`],
    accept_reminder: [`One day left to check your ${name}`, `If you do nothing, it is accepted on ${when(o.reviewDeadline)}.`],
    accepted: [`Done: ${name}`, `You accepted your ${name}. Thank you for ordering.`],
    rejected: [`You rejected your ${name}`, `Your ${price} comes back to your balance on ${when(o.refundDueAt)}.`],
    refunded: [`Money back: ${price}`, `Your ${price} for the ${name} is back in your balance.`],
    failed: [`We could not finish your ${name}`, `Your ${price} comes back to your balance${o.acceptDeadline ? ` by ${when(o.acceptDeadline)}` : ""}.`],
    not_paid: [`Payment did not go through`, `Nothing was charged for your ${name}. You can try again from the order page.`],
  };
  const [title, body] = text[kind];
  return { title, body: `${body} (${TEST_MONEY_BANNER})`, href };
}
