/// The shop's clock. Every minute it looks at open escrowed orders and does
/// what the time calls for: reminds before automatic acceptance, accepts when
/// the review window ends, rejects a change that never came, claims refunds,
/// and gives the money back when the service missed its window.
///
/// A Circle transaction that fails is tried again on a later tick with a new
/// key (one key per 10 minutes), so a stuck order moves without paying twice:
/// the contract refuses a step that already happened.

import { keccak256, stringToHex } from "viem";

import type { CopyNotice } from "./notify.ts";
import type { EscrowAction, EscrowDriver } from "./escrow.ts";
import type { NoticeKind } from "./copy.ts";
import { next, type OrderEvent } from "./orders.ts";
import { REJECTION_HOLD_MS } from "./service.ts";
import type { ShopOrder, ShopStore, OrderPatch } from "./store.ts";

const HOUR = 3_600_000;
export const REMIND_BEFORE_MS = 24 * HOUR;
/// A change that has not arrived this close to the end of the review window is rejected for the buyer.
export const CHANGE_CUTOFF_MS = HOUR;
/// A hold still unconfirmed after this long is read from the contract, then given up.
export const HOLD_STALE_MS = 30 * 60_000;
const KEY_BUCKET_MS = 10 * 60_000;

export type ServiceRunner = (o: ShopOrder) => Promise<void>;

export type ShopWorkerDeps = {
  store: ShopStore;
  driver: EscrowDriver;
  now: () => Date;
  /// Agon's own Circle wallet, for autoAccept (anyone may call it).
  agonWalletId: string;
  notify: CopyNotice;
  /// The service side for Agon's own shop services, keyed by service.
  runners?: Partial<Record<string, ServiceRunner>>;
  log?: (m: string) => void;
};

export function createShopWorker(deps: ShopWorkerDeps) {
  const log = deps.log ?? (() => {});

  async function move(o: ShopOrder, e: OrderEvent, patch: OrderPatch, kind: NoticeKind | null): Promise<ShopOrder | null> {
    const r = next(o, e);
    if ("refused" in r) { log(`order ${o.id}: ${e.type} refused (${r.refused})`); return null; }
    const ok = await deps.store.updateOrder(o.id, { ...patch, state: r.state }, o.state);
    if (!ok) return null;
    const moved = await deps.store.getOrder(o.id);
    if (moved && kind) await deps.notify(moved, kind);
    return moved;
  }

  async function act(o: ShopOrder, action: EscrowAction, walletId: string, hash?: `0x${string}`): Promise<boolean> {
    if (o.escrowJobId === null) return false;
    const attempt = Math.floor(deps.now().getTime() / KEY_BUCKET_MS);
    const r = await deps.driver.act(action, o.escrowJobId, { walletId, ...(hash ? { hash } : {}), attempt });
    if (r !== "done") log(`order ${o.id}: ${action} did not go through (${r.failed})`);
    return r === "done";
  }

  async function one(o: ShopOrder, now: number): Promise<void> {
    const account = await deps.store.getAccount(o.ownerRef);
    if (!account) return;
    const buyer = account.walletId;
    const past = (d: Date | null, slack = 0) => d !== null && now > d.getTime() - slack;

    switch (o.state) {
      case "holding": {
        if (now - o.updatedAt.getTime() < HOLD_STALE_MS) return;
        const found = await deps.driver.existing(account.walletAddress, o.clientReference);
        if (found !== null) {
          await move(o, { type: "hold_confirmed", escrowJobId: found }, { escrowJobId: found }, "started");
        } else {
          await move(o, { type: "hold_failed" }, {}, "not_paid");
        }
        return;
      }
      case "held":
      case "working": {
        if (past(o.acceptDeadline)) {
          if (!(await act(o, "fail", buyer))) return;
          const failed = await move(o, { type: "window_missed" }, {}, null);
          if (failed) await move(failed, { type: "refund_confirmed" }, {}, "refunded");
          return;
        }
        const runner = deps.runners?.[o.service];
        if (runner) await runner(o);
        return;
      }
      case "failed": {
        // A check failed twice: nothing was handed in, so the money comes back once the delivery window ends.
        if (o.escrowJobId === null || !past(o.acceptDeadline)) return;
        if (await act(o, "fail", buyer)) await move(o, { type: "refund_confirmed" }, {}, "refunded");
        return;
      }
      case "delivered": {
        if (past(o.reviewDeadline)) {
          if (await act(o, "auto_accept", deps.agonWalletId)) await move(o, { type: "auto_accepted" }, {}, "accepted");
          return;
        }
        if (o.remindedAt === null && past(o.reviewDeadline, REMIND_BEFORE_MS)) {
          const ok = await deps.store.updateOrder(o.id, { remindedAt: deps.now() }, "delivered");
          if (ok) await deps.notify({ ...o, remindedAt: deps.now() }, "accept_reminder");
        }
        return;
      }
      case "change_asked": {
        if (!past(o.reviewDeadline, CHANGE_CUTOFF_MS)) {
          const runner = deps.runners?.[o.service];
          if (runner) await runner(o);
          return;
        }
        if (await act(o, "reject", buyer, keccak256(stringToHex(`change not delivered: ${o.id}`)))) {
          await move(o, { type: "window_missed" }, { refundDueAt: new Date(now + REJECTION_HOLD_MS) }, "rejected");
        }
        return;
      }
      case "rejected": {
        if (!past(o.refundDueAt)) return;
        if (await act(o, "claim_refund", buyer)) await move(o, { type: "refund_confirmed" }, {}, "refunded");
        return;
      }
      default:
        return;
    }
  }

  return {
    async tick(): Promise<{ looked: number }> {
      const orders = await deps.store.openEscrowOrders(200);
      const now = deps.now().getTime();
      for (const o of orders) {
        try {
          await one(o, now);
        } catch (err) {
          log(`order ${o.id}: ${(err as Error).message}`);
        }
      }
      return { looked: orders.length };
    },
  };
}
