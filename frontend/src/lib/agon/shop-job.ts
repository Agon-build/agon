import { SHOP_COPY } from "./shop-copy.ts";

/// What GET /agon/shop/orders/:id returns under `order`.
export type ShopOrderState =
  | "sample_paying" | "sample_ready" | "not_paid" | "holding" | "held" | "working" | "checking"
  | "delivered" | "change_asked" | "accepted" | "rejected" | "refunded" | "failed" | "disputed";
export type ShopOrderView = {
  id: string; service: string; pay: "per-call" | "escrow"; state: ShopOrderState; brief: Record<string, unknown>;
  price: { amount: number; currency: string; usdCents: number };
  revisions: number; changeNote: string | null; heldLine: string | null;
  acceptDeadline: string | null; reviewDeadline: string | null; refundDueAt: string | null; delivered: boolean;
  createdAt: string; updatedAt: string;
};

export type JobAction = "pay" | "accept" | "change" | "reject";
export type JobStep = { key: "brief" | "sample" | "working" | "delivered" | "done"; label: string; status: "done" | "current" | "next" };
export type JobView = {
  status: string; tone: "ok" | "warn" | "err" | "ink";
  steps: JobStep[]; actions: JobAction[];
  heldLine: string | null; deadlineLine: string | null; refundLine: string | null;
  final: boolean;
};

const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hourCycle: "h23" });
const pick = (d: Date, t: string) => parts.formatToParts(d).find((p) => p.type === t)?.value ?? "";
/// "Sun 29 Nov 09:00 UTC"
const stamp = (d: Date) => `${pick(d, "weekday")} ${pick(d, "day")} ${pick(d, "month")} ${pick(d, "hour")}:${pick(d, "minute")} UTC`;
const at = (iso: string | null) => (iso ? stamp(new Date(iso)) : null);

const STATUS: Record<ShopOrderState, [string, JobView["tone"]]> = {
  sample_paying: ["Making your sample", "ink"],
  sample_ready: ["Sample ready", "warn"],
  not_paid: ["Payment did not go through", "err"],
  holding: ["Setting your money aside", "ink"],
  held: ["Work is starting", "ink"],
  working: ["Work in progress", "ink"],
  checking: ["Checking the work", "ink"],
  delivered: ["Ready for you to check", "warn"],
  change_asked: ["Your change is being made", "ink"],
  accepted: ["Done", "ok"],
  rejected: ["Rejected, money on its way back", "warn"],
  refunded: ["Money back", "ok"],
  failed: ["Could not finish, money on its way back", "err"],
  disputed: ["Under review by Agon", "warn"],
};

const FINAL: ReadonlySet<ShopOrderState> = new Set(["accepted", "refunded", "not_paid"]);
const STAGE: Record<ShopOrderState, number> = {
  sample_paying: 1, sample_ready: 1, not_paid: 1, holding: 2, held: 2, working: 2, checking: 2, change_asked: 2,
  delivered: 3, rejected: 4, refunded: 4, failed: 4, disputed: 4, accepted: 4,
};

export function jobView(o: ShopOrderView): JobView {
  const [status, tone] = STATUS[o.state];
  const labels: [JobStep["key"], string][] = o.pay === "escrow"
    ? [["brief", "Brief"], ["sample", "Sample"], ["working", "Working"], ["delivered", "Delivered"], ["done", "Done"]]
    : [["brief", "Brief"], ["delivered", "Delivered"], ["done", "Done"]];
  const stage = o.pay === "escrow" ? STAGE[o.state] : o.state === "sample_paying" ? 0 : o.state === "delivered" ? 1 : 2;
  const steps = labels.map(([key, label], i) => ({ key, label, status: (i < stage ? "done" : i === stage ? "current" : "next") as JobStep["status"] }));
  const actions: JobAction[] = [];
  if (o.state === "sample_ready") actions.push("pay");
  if (o.state === "delivered") {
    actions.push("accept");
    if (o.pay === "escrow") {
      if (o.revisions < 1) actions.push("change");
      actions.push("reject");
    }
  }
  return {
    status, tone, steps, actions,
    // Money is only held on escrow orders; a per-call order is paid when it runs.
    heldLine: o.pay !== "escrow" ? null : o.heldLine ?? (["held", "working", "checking", "delivered", "change_asked"].includes(o.state) ? SHOP_COPY.heldLine : null),
    deadlineLine: o.state === "delivered" && o.pay === "escrow" && o.reviewDeadline ? `Accepted for you on ${at(o.reviewDeadline)} if you do nothing.`
      : ["held", "working"].includes(o.state) && o.acceptDeadline ? `Due by ${at(o.acceptDeadline)}, or your money comes back.` : null,
    refundLine: o.state === "rejected" && o.refundDueAt ? `Your money comes back on ${at(o.refundDueAt)}.`
      : o.state === "failed" && o.acceptDeadline ? `Your money comes back by ${at(o.acceptDeadline)}.` : null,
    final: FINAL.has(o.state),
  };
}
