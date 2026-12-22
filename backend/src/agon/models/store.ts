/// Model requests and their states. Every change names the state it expects, so
/// a step that arrives late (after a restart, or after the worker closed the
/// request) changes nothing.
///
///   quoted -> reserved -> running -> answered -> charging -> charged
///   quoted -> expired;  any open state -> not_charged

import type pg from "pg";
import type { Hex } from "viem";

import type { AgonNetworkId } from "../network.ts";
import type { Rates } from "./price.ts";
import type { SignedPayment } from "./usage-payment.ts";

export type ModelState = "quoted" | "expired" | "reserved" | "running" | "answered" | "charging" | "charged" | "not_charged";
export const OPEN_STATES: readonly ModelState[] = ["reserved", "running", "answered", "charging"];
export const TEXT_KEPT_MS = 30 * 24 * 60 * 60_000;

export type ModelRequest = {
  id: string; ownerRef: string; walletRef: string; network: AgonNetworkId;
  model: string; rateVersion: string; rates: Rates; fee: bigint;
  /** Null once erased. */
  text: string | null; textHash: Hex; inputBound: number; replyLimit: number; maximum: bigint;
  state: ModelState; quoteExpiresAt: Date;
  payment: SignedPayment | null; signatureNonce: bigint | null; signatureDeadline: Date | null; paymentId: string | null;
  providerRequestId: string | null; stopReason: string | null; inputTokens: number | null; outputTokens: number | null;
  /** What the reply cost Agon; the worst case until the real figure is known. */
  providerCost: bigint;
  charge: bigint | null; txHash: Hex | null; reply: string | null; reason: string | null;
  createdAt: Date; startedAt: Date | null; dispatchedAt: Date | null; finishedAt: Date | null; updatedAt: Date;
};
export type ModelPatch = Partial<Pick<ModelRequest,
  | "payment" | "signatureNonce" | "signatureDeadline" | "paymentId" | "providerRequestId" | "stopReason" | "inputTokens" | "outputTokens"
  | "providerCost" | "charge" | "txHash" | "reply" | "reason" | "dispatchedAt">>;

export type StartInput = { id: string; ownerRef: string; now: Date; dailyProviderCost: bigint; worstCase: bigint; unchargedLimit: number };
export type StartResult = "started" | "already" | "expired" | "busy" | "provider_budget" | "uncharged_limit" | "not_found";

export interface ModelStore {
  insertQuote(r: ModelRequest): Promise<void>;
  get(id: string): Promise<ModelRequest | null>;
  /** The person's started requests, newest first. */
  listByOwner(ownerRef: string, limit: number): Promise<ModelRequest[]>;
  /** Takes the quote once, inside the provider budget and the daily limit on uncharged requests. */
  start(i: StartInput): Promise<StartResult>;
  /** True only when the request was in one of `from`. The signature is erased when the request ends. */
  advance(id: string, from: readonly ModelState[], to: ModelState, patch: ModelPatch, now: Date): Promise<boolean>;
  open(limit: number): Promise<ModelRequest[]>;
  /** Expires old quotes with their text, and erases text and replies after 30 days. */
  tidy(now: Date): Promise<{ expired: number; erased: number }>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMN: Record<keyof ModelPatch, string> = {
  payment: "payment", signatureNonce: "signature_nonce", signatureDeadline: "signature_deadline", paymentId: "payment_id", providerRequestId: "provider_request_id",
  stopReason: "stop_reason", inputTokens: "input_tokens", outputTokens: "output_tokens", providerCost: "provider_cost", charge: "charge", txHash: "tx_hash",
  reply: "reply", reason: "reason", dispatchedAt: "dispatched_at",
};
export const ended = (state: ModelState) => state === "charged" || state === "not_charged";

const big = (v: string | null) => (v === null ? null : BigInt(v));
const sql = (v: unknown) => (typeof v === "bigint" ? v.toString() : v);

type Row = Record<string, any>;
const toRequest = (r: Row): ModelRequest => ({
  id: r.id, ownerRef: r.owner_ref, walletRef: r.wallet_ref, network: r.network, model: r.model, rateVersion: r.rate_version,
  rates: { inputPerM: BigInt(r.input_per_m), outputPerM: BigInt(r.output_per_m) }, fee: BigInt(r.fee),
  text: r.request_text, textHash: r.text_hash, inputBound: r.input_bound, replyLimit: r.reply_limit, maximum: BigInt(r.maximum),
  state: r.state, quoteExpiresAt: r.quote_expires_at, payment: r.payment, signatureNonce: big(r.signature_nonce), signatureDeadline: r.signature_deadline,
  paymentId: r.payment_id, providerRequestId: r.provider_request_id, stopReason: r.stop_reason, inputTokens: r.input_tokens, outputTokens: r.output_tokens,
  providerCost: BigInt(r.provider_cost), charge: big(r.charge), txHash: r.tx_hash, reply: r.reply, reason: r.reason,
  createdAt: r.created_at, startedAt: r.started_at, dispatchedAt: r.dispatched_at, finishedAt: r.finished_at, updatedAt: r.updated_at,
});

export class PostgresModelStore implements ModelStore {
  private pool: pg.Pool;
  constructor(pool: pg.Pool) { this.pool = pool; }

  async insertQuote(r: ModelRequest): Promise<void> {
    const row: Record<string, unknown> = {
      id: r.id, owner_ref: r.ownerRef, wallet_ref: r.walletRef, network: r.network, model: r.model, rate_version: r.rateVersion,
      input_per_m: r.rates.inputPerM, output_per_m: r.rates.outputPerM, fee: r.fee, request_text: r.text, text_hash: r.textHash,
      input_bound: r.inputBound, reply_limit: r.replyLimit, maximum: r.maximum, state: r.state, quote_expires_at: r.quoteExpiresAt,
      payment: r.payment === null ? null : JSON.stringify(r.payment), signature_nonce: r.signatureNonce, signature_deadline: r.signatureDeadline, payment_id: r.paymentId,
      provider_request_id: r.providerRequestId, stop_reason: r.stopReason, input_tokens: r.inputTokens, output_tokens: r.outputTokens,
      provider_cost: r.providerCost, charge: r.charge, tx_hash: r.txHash, reply: r.reply, reason: r.reason,
      created_at: r.createdAt, started_at: r.startedAt, dispatched_at: r.dispatchedAt, finished_at: r.finishedAt, updated_at: r.updatedAt,
    };
    const names = Object.keys(row);
    await this.pool.query(`insert into agon_model_requests (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")})`, Object.values(row).map(sql));
  }

  async get(id: string): Promise<ModelRequest | null> {
    if (!UUID.test(id)) return null;
    const { rows } = await this.pool.query("select * from agon_model_requests where id = $1", [id]);
    return rows[0] ? toRequest(rows[0]) : null;
  }

  async listByOwner(ownerRef: string, limit: number): Promise<ModelRequest[]> {
    const { rows } = await this.pool.query(
      "select * from agon_model_requests where owner_ref = $1 and state not in ('quoted', 'expired') order by created_at desc limit $2", [ownerRef, limit]);
    return rows.map(toRequest);
  }

  async start(i: StartInput): Promise<StartResult> {
    if (!UUID.test(i.id)) return "not_found";
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      const result = await this.startLocked(client, i);
      await client.query(result === "started" ? "commit" : "rollback");
      return result;
    } catch (error) {
      await client.query("rollback");
      if ((error as { code?: string }).code === "23505") return "busy";
      throw error;
    } finally {
      client.release();
    }
  }

  private async startLocked(client: pg.PoolClient, i: StartInput): Promise<StartResult> {
    // One start at a time, so the budget below cannot be passed by two at once.
    await client.query("select pg_advisory_xact_lock(hashtext('agon-models-start'))");
    const { rows } = await client.query("select * from agon_model_requests where id = $1 and owner_ref = $2", [i.id, i.ownerRef]);
    if (!rows[0]) return "not_found";
    const r = toRequest(rows[0]);
    if (r.state === "expired" || (r.state === "quoted" && r.quoteExpiresAt <= i.now)) return "expired";
    if (r.state !== "quoted") return "already";
    const day = `${i.now.toISOString().slice(0, 10)}T00:00:00Z`;
    const { rows: [sum] } = await client.query(
      `select exists (select 1 from agon_model_requests where wallet_ref = $1 and network = $2 and state = any($3)) as busy,
              (select count(*)::int from agon_model_requests where owner_ref = $4 and state = 'not_charged' and dispatched_at >= $5::timestamptz) as uncharged,
              (select coalesce(sum(provider_cost), 0)::text from agon_model_requests where started_at >= $5::timestamptz) as cost`,
      [r.walletRef, r.network, OPEN_STATES, i.ownerRef, day],
    );
    if (sum.busy) return "busy";
    if (sum.uncharged >= i.unchargedLimit) return "uncharged_limit";
    if (BigInt(sum.cost) + i.worstCase > i.dailyProviderCost) return "provider_budget";
    await client.query(
      "update agon_model_requests set state = 'reserved', started_at = $2, updated_at = $2, provider_cost = $3 where id = $1", [i.id, i.now, i.worstCase.toString()]);
    return "started";
  }

  async advance(id: string, from: readonly ModelState[], to: ModelState, patch: ModelPatch, now: Date): Promise<boolean> {
    const values: unknown[] = [id, from, to, now];
    const sets = ["state = $3", "updated_at = $4"];
    for (const key of Object.keys(patch) as (keyof ModelPatch)[]) {
      if (patch[key] === undefined || (key === "payment" && ended(to))) continue;
      values.push(key === "payment" && patch.payment ? JSON.stringify(patch.payment) : sql(patch[key]));
      sets.push(`${COLUMN[key]} = $${values.length}`);
    }
    if (ended(to)) sets.push("payment = null", "finished_at = $4");
    const { rowCount } = await this.pool.query(`update agon_model_requests set ${sets.join(", ")} where id = $1 and state = any($2)`, values);
    return rowCount === 1;
  }

  async open(limit: number): Promise<ModelRequest[]> {
    const { rows } = await this.pool.query("select * from agon_model_requests where state = any($1) order by updated_at limit $2", [OPEN_STATES, limit]);
    return rows.map(toRequest);
  }

  async tidy(now: Date): Promise<{ expired: number; erased: number }> {
    const expired = await this.pool.query(
      "update agon_model_requests set state = 'expired', request_text = null, updated_at = $1 where state = 'quoted' and quote_expires_at <= $1", [now]);
    const erased = await this.pool.query(
      `update agon_model_requests set request_text = null, reply = null, updated_at = $1
        where state in ('charged', 'not_charged') and created_at < $2 and (request_text is not null or reply is not null)`,
      [now, new Date(now.getTime() - TEXT_KEPT_MS)]);
    return { expired: expired.rowCount ?? 0, erased: erased.rowCount ?? 0 };
  }
}
