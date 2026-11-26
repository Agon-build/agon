/// The hidden test service: the service side of a shop order, done at once,
/// so the production checks can run an order end to end before the brand
/// video exists. It takes the held job, hands in a fixed result, and the
/// order is delivered for the buyer to accept, change or reject.
/// Plan 2 replaces it with the brand video service.

import { createHash } from "node:crypto";

import type { EscrowDriver } from "../../shop/escrow.ts";
import type { CopyNotice } from "../../shop/notify.ts";
import { next, type OrderEvent } from "../../shop/orders.ts";
import type { ShopOrder, ShopStore, OrderPatch } from "../../shop/store.ts";

export const TEST_RESULT = "Agon shop test result: this order ran from start to finish on test money.";
export const TEST_RESULT_HASH = `0x${createHash("sha256").update(TEST_RESULT).digest("hex")}` as const;

export function createTestServiceRunner(deps: { store: ShopStore; driver: EscrowDriver; serviceWalletId: string; notify: CopyNotice; now: () => Date }) {
  async function move(o: ShopOrder, e: OrderEvent, patch: OrderPatch): Promise<ShopOrder | null> {
    const r = next(o, e);
    if ("refused" in r) return null;
    if (!(await deps.store.updateOrder(o.id, { ...patch, state: r.state }, o.state))) return null;
    return deps.store.getOrder(o.id);
  }

  return async (o: ShopOrder): Promise<void> => {
    if (o.escrowJobId === null) return;
    const attempt = Math.floor(deps.now().getTime() / 600_000);
    let cur: ShopOrder | null = o;
    if (cur.state === "held") {
      if ((await deps.driver.act("accept", cur.escrowJobId!, { walletId: deps.serviceWalletId, attempt })) !== "done") return;
      cur = await move(cur, { type: "service_started" }, {});
      if (!cur) return;
      await deps.notify(cur, "started");
    }
    if (cur.state === "change_asked") {
      // The change is handed to the buyer off chain: the job stays as handed in, the review clock keeps running.
      cur = await move(cur, { type: "submitted", deliverableHash: TEST_RESULT_HASH }, {});
      if (cur) cur = await move(cur, { type: "check_passed", reviewDeadline: cur.reviewDeadline ?? deps.now() }, {});
      if (cur) await deps.notify(cur, "delivered");
      return;
    }
    if (cur.state !== "working") return;
    if ((await deps.driver.act("submit", cur.escrowJobId!, { walletId: deps.serviceWalletId, hash: TEST_RESULT_HASH, attempt })) !== "done") return;
    cur = await move(cur, { type: "submitted", deliverableHash: TEST_RESULT_HASH }, { deliverableHash: TEST_RESULT_HASH });
    if (!cur) return;
    const job = await deps.driver.read(cur.escrowJobId!);
    const reviewDeadline = job.reviewDeadline ?? new Date(deps.now().getTime() + 72 * 3_600_000);
    cur = await move(cur, { type: "check_passed", reviewDeadline }, { reviewDeadline });
    if (cur) await deps.notify(cur, "delivered");
  };
}
