/// The steps of a shop order. A pure lookup: given where an order is and what
/// happened, it says where the order goes next, or why that cannot happen.

import type { PayKind } from "./catalog.ts";

export type OrderState =
  | "sample_paying"
  | "sample_ready"
  | "not_paid"
  | "holding"
  | "held"
  | "working"
  | "checking"
  | "delivered"
  | "change_asked"
  | "accepted"
  | "rejected"
  | "refunded"
  | "failed"
  | "disputed";

export type OrderEvent =
  | { type: "sample_paid" }
  | { type: "sample_failed" }
  | { type: "hold_sent" }
  | { type: "hold_confirmed"; escrowJobId: bigint }
  | { type: "hold_failed" }
  | { type: "service_started" }
  | { type: "submitted"; deliverableHash: `0x${string}` }
  | { type: "check_passed"; reviewDeadline: Date }
  | { type: "check_failed" }
  | { type: "buyer_accepted" }
  | { type: "buyer_asked_change" }
  | { type: "buyer_rejected" }
  | { type: "auto_accepted" }
  | { type: "window_missed" }
  | { type: "refund_confirmed" }
  | { type: "dispute_opened" };

export type OrderPosition = { state: OrderState; pay: PayKind; revisions: number; checkFailures: number };
export type Step = { state: OrderState; revisions?: number; checkFailures?: number } | { refused: string };

export const MAX_REVISIONS = 1;
export const MAX_CHECK_RETRIES = 1;

const FINAL: ReadonlySet<OrderState> = new Set(["accepted", "refunded", "not_paid"]);
export const isFinal = (s: OrderState) => FINAL.has(s);

const not = (o: OrderPosition, e: OrderEvent): Step => ({ refused: `${e.type}_not_allowed_from_${o.state}` });

function perCall(o: OrderPosition, e: OrderEvent): Step {
  if (o.state === "sample_paying" && e.type === "sample_paid") return { state: "delivered" };
  if (o.state === "sample_paying" && e.type === "sample_failed") return { state: "refunded" };
  if (o.state === "delivered" && e.type === "buyer_accepted") return { state: "accepted" };
  return not(o, e);
}

function escrow(o: OrderPosition, e: OrderEvent): Step {
  switch (`${o.state}:${e.type}`) {
    case "sample_paying:sample_paid": return { state: "sample_ready" };
    // The sample is a pay per call hire: the existing auto-refund returns it.
    case "sample_paying:sample_failed": return { state: "refunded" };
    case "sample_ready:hold_sent": return { state: "holding" };
    case "holding:hold_confirmed": return { state: "held" };
    case "holding:hold_failed": return { state: "not_paid" };
    case "held:service_started": return { state: "working" };
    case "held:window_missed":
    case "working:window_missed": return { state: "failed" };
    // The change did not arrive before the review clock ran out: Agon rejects for the buyer.
    case "change_asked:window_missed": return { state: "rejected" };
    case "working:submitted":
    case "change_asked:submitted": return { state: "checking" };
    case "checking:check_passed": return { state: "delivered" };
    case "checking:check_failed":
      return o.checkFailures < MAX_CHECK_RETRIES ? { state: "working", checkFailures: o.checkFailures + 1 } : { state: "failed" };
    case "delivered:buyer_accepted":
    case "delivered:auto_accepted": return { state: "accepted" };
    case "delivered:buyer_asked_change":
      return o.revisions < MAX_REVISIONS ? { state: "change_asked", revisions: o.revisions + 1 } : { refused: "second_change_is_new_order" };
    case "delivered:buyer_rejected": return { state: "rejected" };
    // The contract opens a dispute only on a rejected job, inside 7 days of the rejection.
    case "rejected:dispute_opened": return { state: "disputed" };
    case "rejected:refund_confirmed":
    case "failed:refund_confirmed":
    case "disputed:refund_confirmed": return { state: "refunded" };
    case "disputed:buyer_accepted": return { state: "accepted" };
    default: return not(o, e);
  }
}

export function next(o: OrderPosition, e: OrderEvent): Step {
  if (isFinal(o.state)) return { refused: "order_closed" };
  return o.pay === "per-call" ? perCall(o, e) : escrow(o, e);
}
