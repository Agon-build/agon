/// My work (R2): one list of everything the signed-in person started, from two sources:
/// agent hires (/agon/stage/history) and Shop orders (/agon/shop/orders). Each source
/// keeps its own failure, so a source that did not load is never shown as "nothing here".
import type { HistoryItem } from "./stage-types.ts";
import type { ShopOrderView } from "./shop-job.ts";

export type WorkSource<T> = { kind: "loading" } | { kind: "error" } | { kind: "off" } | { kind: "ready"; items: T[] };

export type WorkItem = {
  id: string;
  source: "hire" | "shop";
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

export type WorkView = {
  state: "loading" | "ready";
  review: WorkItem[];
  recent: WorkItem[];
  /// Sources that failed, by name, so the page can say which part is missing.
  failed: ("hires" | "shop")[];
  /// True only when every source loaded and none had anything.
  empty: boolean;
};

export function workView(hires: WorkSource<HistoryItem>, orders: WorkSource<ShopOrderView>): WorkView {
  const sources = [hires, orders];
  if (sources.some((s) => s.kind === "loading")) return { state: "loading", review: [], recent: [], failed: [], empty: false };
  const items: WorkItem[] = [
    ...(hires.kind === "ready" ? hires.items.map(hireItem) : []),
    ...(orders.kind === "ready" ? orders.items.map((o) => shopItem(o)) : []),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const failed: WorkView["failed"] = [];
  if (hires.kind === "error") failed.push("hires");
  if (orders.kind === "error") failed.push("shop");
  return {
    state: "ready",
    review: items.filter((i) => i.needsReview),
    recent: items.filter((i) => !i.needsReview),
    failed,
    empty: failed.length === 0 && items.length === 0,
  };
}
