/// My work (R2): one list of everything the signed-in person started, from three
/// sources: agent hires, Shop orders and model replies. Each source
/// keeps its own failure, so a source that did not load is never shown as "nothing here".
import type { ModelRequestView } from "./model-api.ts";
import type { HistoryItem } from "./stage-types.ts";
import type { ShopOrderView } from "./shop-job.ts";

export type WorkSource<T> = { kind: "loading" } | { kind: "error" } | { kind: "off" } | { kind: "ready"; items: T[] };

export type WorkItem = {
  id: string;
  source: "hire" | "shop" | "model";
  title: string;
  status: string;
  tone: "action" | "ok" | "attention" | "waiting" | "error";
  needsReview: boolean;
  href: string;
  at: string;
};

const HIRE_STATUS: Record<string, [string, WorkItem["tone"]]> = {
  delivered: ["Delivered", "ok"],
  working: ["Working", "waiting"],
  paying: ["Paying", "waiting"],
  refunded: ["Money back", "ok"],
  failed: ["Did not finish", "error"],
  quoted: ["Not paid", "waiting"],
};

const SHOP_STATUS: Record<ShopOrderView["state"], [string, WorkItem["tone"]]> = {
  sample_paying: ["Making your sample", "waiting"],
  sample_ready: ["Sample ready to check", "attention"],
  not_paid: ["Payment did not go through", "error"],
  holding: ["Setting your money aside", "waiting"],
  held: ["Work is starting", "waiting"],
  working: ["Working", "waiting"],
  checking: ["Checking the work", "waiting"],
  delivered: ["Ready for you to check", "attention"],
  change_asked: ["Your change is being made", "waiting"],
  accepted: ["Done", "ok"],
  rejected: ["Rejected, money on its way back", "attention"],
  refunded: ["Money back", "ok"],
  failed: ["Could not finish, money on its way back", "error"],
  disputed: ["Under review by Agon", "attention"],
};

/// How long a price can still be paid: the longest approval link the server gives.
export const PRICE_LIVES_MS = 15 * 60_000;
/// Hires without the prices nobody paid in time. Account keeps the full list.
export const currentHires = (items: HistoryItem[], now: number): HistoryItem[] =>
  items.filter((h) => h.state !== "quoted" || now - Date.parse(h.createdAt) < PRICE_LIVES_MS);

export function hireItem(h: HistoryItem): WorkItem {
  const [status, tone] = HIRE_STATUS[h.state] ?? [h.state ? h.state[0]!.toUpperCase() + h.state.slice(1) : "Unknown", "waiting"];
  const title = h.question?.trim() || (h.agent ? `Hire of ${h.agent}` : "Agent hire");
  return { id: `hire:${h.jobId}`, source: "hire", title, status, tone, needsReview: false, href: `/r/${h.jobId}`, at: h.createdAt };
}

export function shopItem(o: ShopOrderView, serviceTitle?: string): WorkItem {
  const [status, tone] = SHOP_STATUS[o.state];
  const title = serviceTitle ?? o.service.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  return {
    id: `shop:${o.id}`, source: "shop", title, status, tone,
    needsReview: o.state === "delivered" || o.state === "sample_ready",
    href: `/shop/jobs/${encodeURIComponent(o.id)}`, at: o.updatedAt || o.createdAt,
  };
}

export function replyItem(r: ModelRequestView): WorkItem {
  const [status, tone]: [string, WorkItem["tone"]] =
    r.state === "charged" ? [r.reply === null ? "Finished" : "Reply ready", "ok"]
    : r.state === "answered" || r.state === "charging" ? ["Confirming payment", "waiting"]
    : r.state === "reserved" || r.state === "running" ? ["Writing", "waiting"]
    : ["Not charged", "attention"];
  return { id: `model:${r.id}`, source: "model", title: `Reply from ${r.name}`, status, tone, needsReview: false, href: `/models?request=${encodeURIComponent(r.id)}`, at: r.createdAt };
}

export type WorkPart = "hires" | "shop" | "replies";
const PART: Record<WorkPart, string> = { hires: "hires", shop: "Shop orders", replies: "model replies" };
export function failedTitle(failed: readonly WorkPart[]): string {
  return failed.length === 3 ? "Your work could not be loaded" : `Your ${failed.map((f) => PART[f]).join(" and ")} could not be loaded`;
}

export type WorkView = {
  state: "loading" | "ready";
  review: WorkItem[];
  recent: WorkItem[];
  /// Sources that failed, by name, so the page can say which part is missing.
  failed: WorkPart[];
  /// True only when every source loaded and none had anything.
  empty: boolean;
  /// Some prices ran out unpaid and are left out here.
  unpaid: boolean;
};

export function workView(hires: WorkSource<HistoryItem>, orders: WorkSource<ShopOrderView>, replies: WorkSource<ModelRequestView>, now: number = Date.now()): WorkView {
  const sources = [hires, orders, replies];
  if (sources.some((s) => s.kind === "loading")) return { state: "loading", review: [], recent: [], failed: [], empty: false, unpaid: false };
  const kept = hires.kind === "ready" ? currentHires(hires.items, now) : [];
  const items: WorkItem[] = [
    ...kept.map(hireItem),
    ...(orders.kind === "ready" ? orders.items.map((o) => shopItem(o)) : []),
    ...(replies.kind === "ready" ? replies.items.map(replyItem) : []),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const failed: WorkView["failed"] = [];
  if (hires.kind === "error") failed.push("hires");
  if (orders.kind === "error") failed.push("shop");
  if (replies.kind === "error") failed.push("replies");
  return {
    state: "ready",
    review: items.filter((i) => i.needsReview),
    recent: items.filter((i) => !i.needsReview),
    failed,
    empty: failed.length === 0 && items.length === 0,
    unpaid: hires.kind === "ready" && kept.length < hires.items.length,
  };
}
