/// Shop orders: a sample paid per call first, then the full price held in the
/// job escrow, delivered, and accepted, changed once, or rejected.
/// Every state change goes through `next` and a compare-and-set on the store,
/// so two taps never move an order twice.

import { keccak256, stringToHex } from "viem";

import { shopServiceFor, type ShelfService } from "./catalog.ts";
import type { EscrowDriver } from "./escrow.ts";
import { localAmount, usdCentsToBaseUnits } from "./money.ts";
import { countryOf } from "./countries.ts";
import { next, type OrderEvent } from "./orders.ts";
import type { ShopOrder, ShopStore } from "./store.ts";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const REJECTION_HOLD_MS = 7 * 24 * 3_600_000; // the contract's REJECTION_WINDOW
const IMAGE_TYPES: ReadonlySet<string> = new Set(["image/png", "image/jpeg", "image/webp", "image/heic"]);
const MAX_NOTE = 1000;

export type Refusal = { refused: string };
export type SamplePayer = (a: { ownerRef: string; listingRef: string; callUrl: string; label: string; amountUsdCents: number; inputs: Record<string, unknown>; idempotencyKey: string }) => Promise<{ jobId: string } | Refusal>;

export type ShopServiceDeps = {
  store: ShopStore;
  env: NodeJS.ProcessEnv;
  driver: EscrowDriver;
  paySample: SamplePayer;
  now: () => Date;
  newId: () => string;
  reviewHours: number;
};

/// Files are checked from what the browser declares before any money moves;
/// the storage step checks the bytes again on upload.
export function briefFilesOk(brief: Record<string, unknown>): boolean {
  const files = brief.files;
  if (files === undefined) return true;
  if (!Array.isArray(files) || files.length > 6) return false;
  return files.every((f) => {
    if (!f || typeof f !== "object") return false;
    const { contentType, bytes } = f as { contentType?: unknown; bytes?: unknown };
    return typeof contentType === "string" && IMAGE_TYPES.has(contentType) && Number.isInteger(bytes) && (bytes as number) > 0 && (bytes as number) <= MAX_UPLOAD_BYTES;
  });
}

export function listingIdOf(listingRef: string): bigint | null {
  const m = /(\d+)$/.exec(listingRef);
  return m ? BigInt(m[1]!) : null;
}

export function termsHashOf(o: Pick<ShopOrder, "id" | "service" | "brief" | "priceUsdCents">, choice: string): `0x${string}` {
  return keccak256(stringToHex(JSON.stringify({ order: o.id, service: o.service, brief: o.brief, choice, priceUsdCents: o.priceUsdCents })));
}

export function createShopService(deps: ShopServiceDeps) {
  const { store } = deps;

  async function own(ownerRef: string, id: string): Promise<ShopOrder | Refusal> {
    const o = await store.getOrder(id);
    return o && o.ownerRef === ownerRef ? o : { refused: "not_found" };
  }

  /// Moves an order one step. Returns the new order, or the reason it could not move.
  async function step(o: ShopOrder, e: OrderEvent, extra: Partial<ShopOrder> = {}): Promise<ShopOrder | Refusal> {
    const r = next(o, e);
    if ("refused" in r) return r;
    const patch = { ...extra, state: r.state, ...(r.revisions !== undefined ? { revisions: r.revisions } : {}), ...(r.checkFailures !== undefined ? { checkFailures: r.checkFailures } : {}) };
    const moved = await store.updateOrder(o.id, patch, o.state);
    const now = await store.getOrder(o.id);
    if (!now) return { refused: "not_found" };
    return moved ? now : { refused: "busy" };
  }

  async function wallet(ownerRef: string) {
    return store.getAccount(ownerRef);
  }

  return {
    async orderSample(ownerRef: string, key: string, brief: Record<string, unknown>): Promise<ShopOrder | Refusal> {
      const service: ShelfService | null = shopServiceFor(key, deps.env);
      if (!service || !service.orderable || service.priceUsdCents === null || service.listingRef === null || service.callUrl === null) return { refused: "not_available" };
      const account = await store.getAccount(ownerRef);
      if (!account) return { refused: "no_account" };
      if (!account.country) return { refused: "no_country" };
      if (!briefFilesOk(brief)) return { refused: "bad_file" };
      const now = deps.now();
      const currency = countryOf(account.country)!.currency;
      const rate = await store.latestRate(currency);
      const shown = localAmount(service.priceUsdCents, rate, now);
      const id = deps.newId();
      const order: ShopOrder = {
        id, ownerRef, service: service.key, pay: service.pay, brief, state: "sample_paying",
        priceUsdCents: service.priceUsdCents, sampleUsdCents: service.pay === "escrow" ? service.samplePriceUsdCents : null,
        currency: shown.kind === "local" ? shown.currency : null, perUsd: shown.kind === "local" ? rate!.perUsd : null,
        rateReadAt: shown.kind === "local" ? rate!.readAt : null, localAmount: shown.kind === "local" ? shown.amount : null,
        sampleJobId: null, escrowJobId: null, clientReference: keccak256(stringToHex(`agon-shop:${id}`)), revisions: 0, checkFailures: 0,
        deliverableHash: null, acceptDeadline: null, reviewDeadline: null, remindedAt: null, changeNote: null, refundDueAt: null,
        createdAt: now, updatedAt: now,
      };
      await store.createOrder(order);
      const pay = service.pay === "per-call" ? service.priceUsdCents : (service.samplePriceUsdCents ?? 0);
      if (pay === 0) return step(order, { type: "sample_paid" });
      const paid = await deps.paySample({ ownerRef, listingRef: service.listingRef, callUrl: service.callUrl, label: service.title, amountUsdCents: pay, inputs: brief, idempotencyKey: `agon-shop:${id}:sample` });
      if ("refused" in paid) {
        await step(order, { type: "sample_failed" });
        return paid;
      }
      return step(order, { type: "sample_paid" }, { sampleJobId: paid.jobId });
    },

    async hold(ownerRef: string, id: string, choice: string): Promise<ShopOrder | Refusal> {
      const o = await own(ownerRef, id);
      if ("refused" in o) return o;
      if (o.state !== "sample_ready") return o.state === "holding" || o.state === "held" ? o : { refused: "not_ready" };
      const account = await wallet(ownerRef);
      const service = shopServiceFor(o.service, deps.env);
      const listingId = service?.listingRef ? listingIdOf(service.listingRef) : null;
      if (!account || listingId === null) return { refused: "not_available" };
      const holding = await step(o, { type: "hold_sent" });
      if ("refused" in holding) {
        const current = await store.getOrder(id);
        return current ?? holding;
      }
      const acceptDeadline = new Date(deps.now().getTime() + deps.reviewHours * 3_600_000);
      const found = await deps.driver.existing(account.walletAddress, o.clientReference);
      if (found !== null) return step(holding, { type: "hold_confirmed", escrowJobId: found }, { escrowJobId: found, acceptDeadline });
      const created = await deps.driver.create({
        buyerWalletId: account.walletId, buyerAddress: account.walletAddress, orderId: o.id, clientReference: o.clientReference,
        listingId, termsHash: termsHashOf(o, choice), amount: usdCentsToBaseUnits(o.priceUsdCents),
      });
      if ("failed" in created) return step(holding, { type: "hold_failed" });
      return step(holding, { type: "hold_confirmed", escrowJobId: created.escrowJobId }, { escrowJobId: created.escrowJobId, acceptDeadline });
    },

    async accept(ownerRef: string, id: string): Promise<ShopOrder | Refusal> {
      const o = await own(ownerRef, id);
      if ("refused" in o) return o;
      if (o.state !== "delivered") return { refused: "not_ready" };
      if (o.pay === "escrow") {
        const account = await wallet(ownerRef);
        if (!account || o.escrowJobId === null) return { refused: "not_ready" };
        const r = await deps.driver.act("accept_submission", o.escrowJobId, { walletId: account.walletId });
        if (r !== "done") return { refused: r.failed };
      }
      return step(o, { type: "buyer_accepted" });
    },

    async askChange(ownerRef: string, id: string, note: string): Promise<ShopOrder | Refusal> {
      const o = await own(ownerRef, id);
      if ("refused" in o) return o;
      const text = note.trim();
      if (!text) return { refused: "empty_note" };
      if (text.length > MAX_NOTE) return { refused: "note_too_long" };
      return step(o, { type: "buyer_asked_change" }, { changeNote: text });
    },

    async reject(ownerRef: string, id: string, reason: string): Promise<ShopOrder | Refusal> {
      const o = await own(ownerRef, id);
      if ("refused" in o) return o;
      if (o.state !== "delivered" || o.escrowJobId === null) return { refused: "not_ready" };
      const account = await wallet(ownerRef);
      if (!account) return { refused: "not_ready" };
      const reasonHash = keccak256(stringToHex(reason.trim().slice(0, MAX_NOTE) || "rejected"));
      const r = await deps.driver.act("reject", o.escrowJobId, { walletId: account.walletId, hash: reasonHash });
      if (r !== "done") return { refused: r.failed };
      return step(o, { type: "buyer_rejected" }, { refundDueAt: new Date(deps.now().getTime() + REJECTION_HOLD_MS) });
    },

    get: own,
    list: (ownerRef: string, limit = 50) => store.listOrders(ownerRef, Math.min(limit, 100)),
    step,
  };
}

export type ShopService = ReturnType<typeof createShopService>;
