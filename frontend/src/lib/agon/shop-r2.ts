/// R2 Shop screens (frames group 6, "Business services and delivery"): what each
/// screen says, worked out from the shop API so the pages only lay it out.
/// Shop words only (see shop-copy.ts): never agent, wallet, USDC, chain or escrow.

import type { ShopOrderView } from "./shop-job.ts";
import type { ShopMoney, ShopShelfService } from "./shop-shelf.ts";

export type Tone = "action" | "evidence" | "ok" | "attention" | "waiting" | "error";

const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/// "NGN 8,000" or "USD 49.00", as the frames write it.
export function money(m: { amount: number; currency: string } | null | undefined): string | null {
  if (!m) return null;
  return m.currency === "USD" ? `USD ${m.amount.toFixed(2)}` : `${m.currency} ${num.format(m.amount)}`;
}

const CURRENCY_NAME: Record<string, string> = { NGN: "naira", KES: "shillings", GHS: "cedis" };
export const currencyName = (code: string) => CURRENCY_NAME[code] ?? code;

const fmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hourCycle: "h23" });
/// "25 Dec, 15:00 UTC"
export function when(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day} ${p.month}, ${p.hour}:${p.minute} UTC`;
}

export type ServiceRow = { key: string; title: string; detail: string; price: string | null; href: string | null; icon: "video" | "photo" | "pen" | "book" | "sheet" | "box" };

const ICON: Record<string, ServiceRow["icon"]> = { "brand-video": "video", "product-photos": "photo", "logo-kit": "pen", "social-pack": "book", books: "sheet" };

/// One row per shelf service. A service that cannot be ordered says so and has no link.
export function serviceRows(services: ShopShelfService[]): ServiceRow[] {
  return services.map((s) => {
    const open = s.orderable && s.price !== null;
    return {
      key: s.key, title: s.title,
      detail: !open ? "Orders closed" : s.pay === "escrow" ? `Sample first · ${s.deliveryTime}` : s.deliveryTime,
      price: open ? money(s.price) : null,
      href: open ? `/shop/order/${encodeURIComponent(s.key)}` : null,
      icon: ICON[s.key] ?? (/video/.test(s.key) ? "video" : /photo/.test(s.key) ? "photo" : /logo/.test(s.key) ? "pen" : /social|post/.test(s.key) ? "book" : /book|invoice/.test(s.key) ? "sheet" : "box"),
    };
  });
}

/// The order page's numbers before anything is paid.
export function orderTotals(s: Pick<ShopShelfService, "pay" | "price" | "samplePrice">): { lines: [string, string][]; total: [string, string] | null; pay: string | null } {
  const price = money(s.price);
  if (s.pay === "per-call") return { lines: [], total: price ? ["One payment", price] : null, pay: price };
  const sample = money(s.samplePrice);
  if (!sample || !s.price || !s.samplePrice || s.price.currency !== s.samplePrice.currency) return { lines: price ? [["Full job later", price]] : [], total: null, pay: sample };
  const both = money({ amount: s.price.amount + s.samplePrice.amount, currency: s.price.currency });
  return { lines: [["Sample now", sample], ["Full job later", price!]], total: ["Both together", both!], pay: sample };
}

/// What the buyer can look at. The order API does not send it yet (backend gap 1);
/// until it does, nothing is shown as viewable and acceptance is not offered.
export type ShopPreview = { kind: "video" | "image" | "text"; url: string };
export function previewOf(o: ShopOrderView): ShopPreview | null {
  const p = (o as ShopOrderView & { preview?: unknown }).preview as Partial<ShopPreview> | null | undefined;
  if (!p || typeof p.url !== "string" || !/^https:\/\//.test(p.url)) return null;
  return p.kind === "video" || p.kind === "image" || p.kind === "text" ? { kind: p.kind, url: p.url } : null;
}

/// The word the frames use for the thing being made: "Check your video".
const THING: Record<string, string> = { "brand-video": "video", "product-photos": "photos", "logo-kit": "logo", "social-pack": "posts", books: "books" };
export const thingOf = (service: string) => THING[service] ?? "order";

/// Amounts the order API will add (backend gaps 2 and 7). Read when present, never invented.
export function sampleMoney(o: ShopOrderView): string | null {
  const s = (o as ShopOrderView & { samplePrice?: { amount: number; currency: string } | null }).samplePrice;
  return s && typeof s.amount === "number" && typeof s.currency === "string" ? money(s) : null;
}

/// What the preview card shows: the line the buyer asked for, else the business name.
export function cardText(o: ShopOrderView): { headline: string; label: string } {
  const b = o.brief as Record<string, unknown>;
  const str = (k: string) => (typeof b[k] === "string" ? (b[k] as string).trim() : "");
  return { headline: str("line") || str("name") || "Your order", label: `${str("sells") || str("name") || "Order"}   /   01` };
}

export type JobKey =
  | "making-sample" | "sample" | "holding" | "working" | "change-requested" | "review" | "missing"
  | "accepted" | "refund-pending" | "dispute" | "refunded" | "failed" | "not-paid";

export type JobScreen = {
  key: JobKey; title: string; subtitle: string;
  notice: { tone: Tone; title: string; body: string } | null;
  preview: ShopPreview | null;
  canAccept: boolean; canChange: boolean; canReject: boolean; canHold: boolean;
  /// Keeps checking the order while work is moving.
  live: boolean;
};

export function jobScreen(o: ShopOrderView, service: string): JobScreen {
  const price = money(o.price)!;
  const escrow = o.pay === "escrow";
  const thing = thingOf(o.service);
  const preview = previewOf(o);
  const base = { preview, canAccept: false, canChange: false, canReject: false, canHold: false, live: false };
  const due = when(o.acceptDeadline);
  const review = when(o.reviewDeadline);
  const sample = sampleMoney(o);
  switch (o.state) {
    case "sample_paying":
      return { ...base, key: "making-sample", title: escrow ? "Making your sample" : `Making your ${thing}`, subtitle: escrow ? `${service}  ·  Sample paid` : `${service}  ·  ${price} paid`, live: true,
        notice: { tone: "evidence", title: "In progress", body: escrow ? "Check back here for your sample." : `Check back here for the ${thing}.` } };
    case "sample_ready":
      return { ...base, key: "sample", title: "Your sample", subtitle: `${service}  ·  Sample paid`, canHold: true, notice: null };
    case "holding":
      return { ...base, key: "holding", title: "Holding your payment", subtitle: `${service}  ·  ${price}`, live: true,
        notice: { tone: "waiting", title: `Holding ${price}`, body: "This takes a few minutes. The seller is not paid yet." } };
    case "held":
    case "working":
    case "checking":
      return { ...base, key: "working", title: `Making your ${thing}`, subtitle: `${service}  ·  ${price} held`, live: true,
        notice: { tone: "evidence", title: due ? `Due ${due}` : "In progress", body: `You'll have 72 hours to review the delivery. Check back here for the ${thing}.` } };
    case "change_asked":
      return { ...base, key: "change-requested", title: "Change requested", subtitle: `${service}  ·  ${price} held`, live: true,
        notice: { tone: "evidence", title: "The seller has your note", body: "You've used the included change. Check My work for the new version." } };
    case "delivered": {
      const canChange = escrow && o.revisions < 1;
      if (!preview) {
        return { ...base, key: "missing", title: "Preview unavailable", subtitle: `${service}  ·  Check the deadline`,
          notice: { tone: "attention", title: "We couldn't open the file", body: review
            ? `The review deadline may still apply: ${review}. Contact support now. Do not accept unseen work.`
            : "The review deadline may still apply. Contact support now. Do not accept unseen work." } };
      }
      return { ...base, key: "review", title: `Check your ${thing}`, subtitle: escrow ? `${service}  ·  ${price} held` : `${service}  ·  ${price} paid`,
        canAccept: true, canChange, canReject: escrow,
        notice: escrow && review ? { tone: "attention", title: `Review by ${review}`, body: `If you do nothing, the ${thing} is accepted and the seller gets paid.` } : null };
    }
    case "accepted":
      return { ...base, key: "accepted", title: "Order complete", subtitle: `${service}  ·  Accepted`,
        notice: escrow
          ? { tone: "ok", title: `${price} released`, body: `The seller has been paid. ${sample ? `The ${sample} sample` : "The sample"} was a separate charge.` }
          : { tone: "ok", title: `${price} paid`, body: "The seller has been paid. This order is finished." } };
    case "rejected":
      return { ...base, key: "refund-pending", title: "Refund pending", subtitle: `${service}  ·  Rejected`, live: true,
        notice: { tone: "attention", title: `${price} still held`, body: when(o.refundDueAt)
          ? `Your money comes back on ${when(o.refundDueAt)} unless the seller disputes. The money hasn't returned yet.`
          : "Check this order for the refund date or a dispute update. The money hasn't returned yet." } };
    case "disputed":
      return { ...base, key: "dispute", title: "Under review", subtitle: `${service}  ·  ${price} held`, live: true,
        notice: { tone: "attention", title: "Agon is reviewing the order", body: "The seller disputed the rejection. Your money stays held until there's a decision." } };
    case "refunded": {
      // A hold leaves a delivery deadline behind; a sample or one-payment order never had one.
      const held = escrow && o.acceptDeadline !== null;
      return { ...base, key: "refunded", title: "Refund complete", subtitle: held ? `${service}  ·  Held payment` : `${service}  ·  Payment`,
        notice: held
          ? { tone: "ok", title: `${price} returned`, body: "The held payment is back in your test balance. The sample was paid separately." }
          : { tone: "ok", title: "Payment returned", body: "The payment is back in your test balance." } };
    }
    case "failed":
      return { ...base, key: "failed", title: "Could not finish", subtitle: `${service}  ·  ${price} held`, live: true,
        notice: { tone: "error", title: `The ${thing} did not arrive`, body: due ? `Your money comes back by ${due}.` : "Your money comes back to your test balance." } };
    case "not_paid":
      return { ...base, key: "not-paid", title: "Payment did not go through", subtitle: service,
        notice: { tone: "error", title: "Nothing was held", body: "Your balance did not change for the full job. Order again from the shop." } };
  }
}
