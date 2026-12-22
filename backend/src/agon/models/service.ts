/// One paid model reply: quote, confirm, run, charge. The rule everywhere: no
/// saved reply, no charge. Only this file moves money or releases a limit; the
/// worker calls into it for requests a restart left open.

import { createHash, randomUUID } from "node:crypto";
import type { Address } from "viem";

import type { AgonNetwork } from "../network.ts";
import { budgetWalletRef } from "../payments/budget-wallets.ts";
import type { BudgetWallet, PaymentsStore } from "../payments/types.ts";
import { offerFor, REPLY_LIMITS } from "./catalog.ts";
import { chargeFor, maximumFor, part } from "./price.ts";
import type { ModelProvider } from "./provider.ts";
import type { ModelPatch, ModelRequest, ModelStore } from "./store.ts";
import type { SettleResult, UsagePayments } from "./usage-payment.ts";

export const QUOTE_MS = 5 * 60_000;
export const MAX_CHARS = 12_000;
export const MAX_TOKENS_IN = 4_000;
export const UNCHARGED_A_DAY = 10;
/// How long one charge is left alone before another may be sent for it.
export const RETRY_CHARGE_MS = 90_000;
const LIST_LIMIT = 50;
/// Stop reasons that mean the buyer got a reply. Anything else is not charged.
const FINISHED = new Set(["end_turn", "max_tokens"]);

export type Refusal =
  | "off" | "testers_only" | "terms_required" | "unknown_model" | "rate_expired" | "invalid_text" | "text_too_long" | "invalid_reply_limit" | "count_failed"
  | "not_found" | "expired" | "busy" | "frozen" | "over_per_hire" | "over_daily" | "low_balance" | "balance_unknown" | "provider_budget" | "uncharged_limit"
  | "new_wallets_paused";
export type NotCharged = "declined" | "no_reply" | "provider_failed" | "interrupted" | "payment_setup_failed" | "payment_failed" | "over_daily" | "over_per_hire";
export type ModelsSettings = {
  accepting: boolean;
  /** Why it is not accepting, for the log only. */
  reason: string | null;
  payTo: Address | null; fee: bigint; dailyProviderCost: bigint;
  /** Owner references that may buy; null means anyone signed in. */
  testers: Set<string> | null;
};
export type ModelServiceDeps = {
  store: ModelStore; payments: PaymentsStore; usage: UsagePayments; provider: ModelProvider; settings: ModelsSettings; network: AgonNetwork;
  ensureWallet: (ownerRef: string) => Promise<BudgetWallet>;
  balanceOf: (a: Address) => Promise<bigint | null>;
  termsAccepted: (ownerRef: string) => Promise<boolean>;
  newWalletAllowed: () => boolean;
  now: () => Date;
  log: (m: string) => void;
  /** Runs the work after the person has their answer. */
  defer: (work: () => Promise<void>) => void;
};
type Outcome = { ok: true; request: ModelRequest } | { ok: false; code: Refusal };

export interface ModelService {
  quote(ownerRef: string, i: { model: string; text: string; replyLimit: number }): Promise<Outcome>;
  confirm(ownerRef: string, id: string): Promise<Outcome>;
  get(ownerRef: string, id: string): Promise<ModelRequest | null>;
  list(ownerRef: string): Promise<ModelRequest[]>;
  /** Charges a saved reply, or tries again while the signature is still good. */
  charge(r: ModelRequest): Promise<void>;
  /** Ends a request with no reply at no cost. */
  close(r: ModelRequest, reason: NotCharged): Promise<void>;
  /** Settles what happened once the signature can no longer be used. */
  resolve(r: ModelRequest): Promise<void>;
}

const spendKey = (id: string) => `model:${id}`;
const sendable = (text: unknown): text is string => typeof text === "string" && text.trim() !== "" && !text.includes("\u0000") && !/\p{Surrogate}/u.test(text);

export function createModelService(d: ModelServiceDeps): ModelService {
  const refuse = (code: Refusal): Outcome => ({ ok: false, code });
  const closedTo = (ownerRef: string): Refusal | null =>
    !d.settings.accepting || !d.settings.payTo ? "off" : d.settings.testers && !d.settings.testers.has(ownerRef) ? "testers_only" : null;
  const owned = async (ownerRef: string, id: string) => {
    const r = await d.store.get(id);
    return r && r.ownerRef === ownerRef ? r : null;
  };

  /// The limit is released first, then the row is closed. If the server stops
  /// between the two, the worker closes the row again and nothing is stranded.
  async function free(r: ModelRequest, reason: NotCharged, patch: ModelPatch = {}): Promise<void> {
    await d.payments.finishSpend(r.walletRef, spendKey(r.id), { state: "failed" });
    if (await d.store.advance(r.id, [r.state], "not_charged", { ...patch, reason }, d.now())) d.log(`request ${r.id}: not charged, ${reason}`);
  }

  async function charged(r: ModelRequest, amount: bigint, txHash: ModelRequest["txHash"]): Promise<void> {
    await d.payments.settleSpendAt(r.walletRef, spendKey(r.id), { amount, txHash });
    if (await d.store.advance(r.id, ["charging"], "charged", { charge: amount, txHash }, d.now())) d.log(`request ${r.id}: charged ${amount} base units, tx ${txHash ?? "not reported"}`);
  }

  /// Whether the wallet's signature was spent. Circle can refuse a repeat of a
  /// payment that did go through, so "failed" alone never means "free".
  /// An unspent signature means "free" only when no other charge for it can still
  /// be on its way (`final`); otherwise the request keeps confirming.
  async function byChain(r: ModelRequest, final: boolean): Promise<void> {
    const wallet = await d.payments.getBudgetWallet(r.ownerRef, r.network);
    const used = wallet && r.signatureNonce !== null ? await d.usage.signatureUsed(wallet.address, r.signatureNonce) : null;
    if (used === null) return d.log(`request ${r.id}: the chain could not be read, still confirming the payment`);
    if (used) return charged(r, r.charge!, null);
    if (final) return free(r, "payment_failed");
    d.log(`request ${r.id}: an earlier charge may still land, still confirming the payment`);
  }

  async function apply(r: ModelRequest, result: SettleResult, final: boolean): Promise<void> {
    if (result.state === "completed") return charged(r, result.amount, result.txHash);
    if (result.state === "failed") { d.log(`request ${r.id}: Circle refused the charge, ${result.reason}`); return byChain(r, final); }
    if (result.state === "pending" && result.paymentId && result.paymentId !== r.paymentId) await d.store.advance(r.id, ["charging"], "charging", { paymentId: result.paymentId }, d.now());
    d.log(`request ${r.id}: charge not confirmed yet, ${result.state === "unknown" ? result.detail : "pending"}`);
  }

  async function charge(r: ModelRequest): Promise<void> {
    if ((r.state !== "answered" && r.state !== "charging") || !r.payment || r.inputTokens === null || r.outputTokens === null) return;
    const amount = r.charge ?? chargeFor({ inputTokens: r.inputTokens, outputTokens: r.outputTokens, rates: r.rates, fee: r.fee, maximum: r.maximum }).charge;
    if (r.state === "answered" && !(await d.store.advance(r.id, ["answered"], "charging", { charge: amount }, d.now()))) return;
    const sentAt = d.now().getTime();
    const result = await d.usage.settle(r.payment, amount);
    // Only the first charge, answered before the worker may repeat it, is known to be the only one.
    const only = r.state === "answered" && d.now().getTime() - sentAt < RETRY_CHARGE_MS;
    await apply({ ...r, state: "charging", charge: amount }, result, only);
  }

  async function run(id: string, wallet: BudgetWallet): Promise<void> {
    let r = (await d.store.get(id))!;
    try {
      const terms = await d.usage.terms({ payTo: d.settings.payTo!, maximum: r.maximum });
      const { payment, nonce, deadline } = await d.usage.sign({ walletId: wallet.walletId, address: wallet.address, terms });
      const signed = { payment, signatureNonce: nonce, signatureDeadline: deadline };
      if (!(await d.store.advance(id, ["reserved"], "reserved", signed, d.now()))) return;
      const check = await d.usage.verify(payment);
      if (!check.ok) throw new Error(`Circle did not accept the payment, ${check.reason}`);
    } catch (e) {
      d.log(`request ${id}: payment setup failed: ${(e as Error).message}`);
      return free(r, "payment_setup_failed", { providerCost: 0n });
    }
    // From here Anthropic may bill Agon, so the row says so before anything is sent.
    if (!(await d.store.advance(id, ["reserved"], "running", { dispatchedAt: d.now() }, d.now()))) return;
    r = (await d.store.get(id))!;
    if (r.state !== "running" || r.text === null) return;

    const out = await d.provider.run({ model: r.model, text: r.text, maxTokens: r.replyLimit });
    if (out.kind === "error") {
      d.log(`request ${id}: the provider failed, ${out.detail}`);
      return free(r, "provider_failed", out.billed === "no" ? { providerCost: 0n } : {});
    }
    const usage: ModelPatch = {
      stopReason: out.stopReason, inputTokens: out.inputTokens, outputTokens: out.outputTokens, providerRequestId: out.requestId,
      providerCost: part(out.inputTokens, r.rates.inputPerM) + part(out.outputTokens, r.rates.outputPerM),
    };
    if (out.stopReason === "refusal") return free(r, "declined", usage);
    if (out.text.trim() === "" || !FINISHED.has(out.stopReason ?? "")) return free(r, "no_reply", usage);
    if (!(await d.store.advance(id, ["running"], "answered", { ...usage, reply: out.text.replaceAll("\u0000", "") }, d.now()))) return d.log(`request ${id}: the reply came after the request was closed`);
    await charge((await d.store.get(id))!);
  }

  return {
    async quote(ownerRef, i) {
      const closed = closedTo(ownerRef);
      if (closed) return refuse(closed);
      // Counting sends the text to Anthropic, so everything else is checked first.
      if (!(await d.termsAccepted(ownerRef))) return refuse("terms_required");
      const found = offerFor(i.model, d.now());
      if (!found.ok) return refuse(found.code);
      if (!(REPLY_LIMITS as readonly number[]).includes(i.replyLimit)) return refuse("invalid_reply_limit");
      if (!sendable(i.text)) return refuse("invalid_text");
      if (i.text.length > MAX_CHARS) return refuse("text_too_long");
      let counted: number;
      try {
        counted = await d.provider.count({ model: i.model, text: i.text });
      } catch (e) {
        d.log(`quote: ${(e as Error).message}`);
        return refuse("count_failed");
      }
      if (counted > MAX_TOKENS_IN) return refuse("text_too_long");
      const { offer } = found;
      const price = maximumFor({ counted, replyLimit: i.replyLimit, rates: offer.rates, fee: d.settings.fee });
      const now = d.now();
      const request: ModelRequest = {
        id: randomUUID(), ownerRef, walletRef: budgetWalletRef(ownerRef), network: d.network.id, model: offer.model, rateVersion: offer.rateVersion, rates: offer.rates, fee: d.settings.fee,
        text: i.text, textHash: `0x${createHash("sha256").update(i.text, "utf8").digest("hex")}`, inputBound: price.inputBound, replyLimit: i.replyLimit, maximum: price.maximum,
        state: "quoted", quoteExpiresAt: new Date(now.getTime() + QUOTE_MS), payment: null, signatureNonce: null, signatureDeadline: null, paymentId: null, providerRequestId: null,
        stopReason: null, inputTokens: null, outputTokens: null, providerCost: 0n, charge: null, txHash: null, reply: null, reason: null,
        createdAt: now, startedAt: null, dispatchedAt: null, finishedAt: null, updatedAt: now,
      };
      await d.store.insertQuote(request);
      return { ok: true, request };
    },

    async confirm(ownerRef, id) {
      const r = await owned(ownerRef, id);
      if (!r) return refuse("not_found");
      if (r.state === "expired") return refuse("expired");
      if (r.state !== "quoted") return { ok: true, request: r }; // a second tap gets the same request
      const closed = closedTo(ownerRef);
      if (closed) return refuse(closed);
      if (!(await d.termsAccepted(ownerRef))) return refuse("terms_required");

      let wallet = await d.payments.getBudgetWallet(ownerRef, d.network.id);
      if (!wallet) {
        if (!d.newWalletAllowed()) return refuse("new_wallets_paused");
        wallet = await d.ensureWallet(ownerRef);
      }
      if (wallet.frozen) return refuse("frozen");
      if (r.maximum > wallet.perHireCap) return refuse("over_per_hire");
      const [balance, reserved, owed] = await Promise.all([
        d.balanceOf(wallet.address).catch(() => null), d.payments.reservedTotal(r.walletRef, d.network.id), d.payments.listOwedFees(wallet.address, d.network.id)]);

      const started = await d.store.get(id);
      if (started && started.state !== "quoted" && started.state !== "expired") return { ok: true, request: started };
      if (balance === null) return refuse("balance_unknown");
      if (balance - reserved - owed.reduce((sum, p) => sum + p.amount, 0n) < r.maximum) return refuse("low_balance");

      const start = await d.store.start({ id, ownerRef, now: d.now(), dailyProviderCost: d.settings.dailyProviderCost, worstCase: r.maximum - r.fee, unchargedLimit: UNCHARGED_A_DAY });
      const current = (await d.store.get(id))!;
      if (start === "already") return { ok: true, request: current };
      if (start !== "started") return refuse(start);

      const limit = await d.payments.reserveSpend({
        walletRef: r.walletRef, idempotencyKey: spendKey(id), network: d.network.id, amount: r.maximum, payee: d.settings.payTo!, jobId: null,
        perPaymentCap: wallet.perHireCap, dailyCap: wallet.dailyCap, now: d.now(),
      });
      if (limit === "over_daily" || limit === "over_per_payment") {
        const code = limit === "over_daily" ? "over_daily" : "over_per_hire";
        await free(current, code, { providerCost: 0n });
        return refuse(code);
      }
      const payer = wallet;
      d.defer(() => run(id, payer).catch((e) => d.log(`request ${id}: stopped, ${(e as Error).name}`)));
      return { ok: true, request: current };
    },

    get: owned,
    list: (ownerRef) => d.store.listByOwner(ownerRef, LIST_LIMIT),
    charge,
    close: (r, reason) => free(r, reason),
    async resolve(r) {
      if (r.state !== "charging") return;
      if (r.paymentId) {
        const result = await d.usage.status(r.paymentId);
        if (result.state === "completed" || result.state === "failed") return apply(r, result, true);
      }
      return byChain(r, true);
    },
  };
}
