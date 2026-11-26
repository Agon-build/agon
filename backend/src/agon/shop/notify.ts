/// Puts shop messages on the existing delivery queue (bell and email), which
/// sends them with its retries. One message per order step: the event key
/// makes a repeat a no-op.

import { notice, type NoticeKind } from "./copy.ts";
import type { ShopOrder } from "./store.ts";

export type CopyNotice = (o: ShopOrder, kind: NoticeKind) => Promise<void>;

export type DeliveryQueue = {
  enqueue(rows: { eventKey: string; channel: "bell" | "email"; operator: string; title: string; body: string; href: string }[], now: Date): Promise<number>;
};

/// ownerRef is "op:<address>"; the delivery queue is keyed by the address.
export const operatorOf = (ownerRef: string) => (ownerRef.startsWith("op:") ? ownerRef.slice(3) : ownerRef).toLowerCase();

export function createNotifier(deps: { queue: DeliveryQueue; siteUrl: string; now: () => Date }): CopyNotice {
  return async (o, kind) => {
    const m = notice(o, kind, deps.siteUrl);
    const eventKey = `shop:${o.id}:${kind}${o.revisions > 0 && kind === "delivered" ? `:${o.revisions}` : ""}`;
    const operator = operatorOf(o.ownerRef);
    await deps.queue.enqueue([
      { eventKey, channel: "bell", operator, ...m },
      { eventKey, channel: "email", operator, ...m },
    ], deps.now());
  };
}
