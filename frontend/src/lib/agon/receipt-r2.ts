import type { LiveView, ReceiptNode } from "./stage-types.ts";
import { formatUsdcAtomic, parseUsdcText } from "./stage-view.ts";

/// What a job really cost the buyer, read from its payments. The agent's price and Agon's fee are
/// two separate payments, so neither one alone is the total.
export type ReceiptMoney = {
  state: "Paid" | "Confirming" | "Not paid" | "Refunded" | "Refund pending";
  price: string;
  fee: string | null;
  /** Agon's fee is owed but has not left the wallet yet. */
  feeOwed: boolean;
  total: string;
  refund: string | null;
};

const text = (value: string) => formatUsdcAtomic(parseUsdcText(value) ?? 0n);

export function receiptMoney(receipt: ReceiptNode | null): ReceiptMoney | null {
  if (!receipt) return null;
  const hires = receipt.payments.filter((p) => p.kind === "hire");
  const hire = hires.find((p) => p.status === "settled") ?? hires.find((p) => p.status !== "failed") ?? null;
  const fee = receipt.payments.find((p) => p.kind === "fee" && p.status !== "failed") ?? null;
  const refund = receipt.payments.find((p) => p.kind === "refund" && p.status !== "failed") ?? null;
  const price = hire?.amount ?? receipt.price;
  const state = refund ? (refund.status === "settled" ? "Refunded" : "Refund pending")
    : hire ? (hire.status === "settled" ? "Paid" : "Confirming")
    : hires.length === 0 && receipt.state === "paying" ? "Confirming" : "Not paid";
  return {
    state,
    price: text(price),
    fee: fee ? text(fee.amount) : null,
    feeOwed: fee !== null && fee.status !== "settled",
    total: formatUsdcAtomic((parseUsdcText(price) ?? 0n) + (fee ? parseUsdcText(fee.amount) ?? 0n : 0n)),
    refund: refund ? text(refund.amount) : null,
  };
}

/// "Paid $0.21 test money", or what happened instead when nothing was paid.
export function receiptRowText(receipt: ReceiptNode | null, unit: string, show: (usd: string) => string): string {
  const money = receiptMoney(receipt);
  if (!money) return "Every payment for this job";
  if (money.state === "Paid") return `Paid ${show(money.total)} ${unit}`;
  if (money.state === "Refunded") return `Refunded ${show(money.refund!)} ${unit}`;
  if (money.state === "Refund pending") return `Refund of ${show(money.refund!)} ${unit} pending`;
  if (money.state === "Confirming") return `Confirming ${show(money.total)} ${unit}`;
  return "Nothing was paid";
}

const WHEN = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });

const utc = (iso: string | null | undefined): string | null => {
  const at = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(at) ? null : `${WHEN.format(at)} UTC`;
};

/// The line under the title: the payment state and when it happened, or when the job started if that time is unknown.
export function receiptWhen(live: Pick<LiveView, "startedAt" | "receipt" | "paidAt">): string {
  const state = receiptMoney(live.receipt)?.state ?? "Not paid";
  const settled = state === "Paid" ? utc(live.paidAt)
    : state === "Refunded" ? utc(live.receipt?.payments.find((p) => p.kind === "refund" && p.status === "settled")?.paidAt) : null;
  if (settled) return `${state}  ·  ${settled}`;
  const started = utc(live.startedAt);
  return started ? `${state}  ·  Started ${started}` : state;
}
