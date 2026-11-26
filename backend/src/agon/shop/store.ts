import type pg from "pg";

import type { PayKind, ShopServiceKey } from "./catalog.ts";
import type { CountryCode } from "./countries.ts";
import type { Rate } from "./money.ts";
import type { OrderState } from "./orders.ts";

export type ShopAccount = {
  ownerRef: string;
  email: string;
  walletId: string;
  walletAddress: `0x${string}`;
  country: CountryCode | null;
  createdAt: Date;
};

export type GrantKind = "first" | "daily";
export type GrantRow = {
  id: string;
  ownerRef: string;
  email: string;
  walletAddress: `0x${string}`;
  ipRange: string;
  kind: GrantKind;
  amount: bigint;
  circleTxId: string;
  createdAt: Date;
};
export type GrantFilter = { email?: string; walletAddress?: string; ipRange?: string; ownerRef?: string; kind?: GrantKind };

export type ShopOrder = {
  id: string;
  ownerRef: string;
  service: ShopServiceKey;
  pay: PayKind;
  brief: Record<string, unknown>;
  state: OrderState;
  priceUsdCents: number;
  sampleUsdCents: number | null;
  currency: string | null;
  perUsd: number | null;
  rateReadAt: Date | null;
  localAmount: number | null;
  sampleJobId: string | null;
  escrowJobId: bigint | null;
  clientReference: `0x${string}`;
  revisions: number;
  checkFailures: number;
  deliverableHash: `0x${string}` | null;
  acceptDeadline: Date | null;
  reviewDeadline: Date | null;
  remindedAt: Date | null;
  changeNote: string | null;
  refundDueAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/// Fields an update may change. The owner, service, price and the currency the
/// order was priced in never change after the order exists.
export type OrderPatch = Partial<Pick<ShopOrder, "state" | "sampleJobId" | "escrowJobId" | "revisions" | "checkFailures" | "deliverableHash" | "acceptDeadline" | "reviewDeadline" | "remindedAt" | "changeNote" | "refundDueAt">>;

export const OPEN_ESCROW_STATES: readonly OrderState[] = ["holding", "held", "working", "change_asked", "checking", "delivered", "rejected", "failed", "disputed"];

export interface ShopStore {
  getAccount(ownerRef: string): Promise<ShopAccount | null>;
  upsertAccount(a: Omit<ShopAccount, "createdAt" | "country"> & { country?: CountryCode | null }): Promise<void>;
  setCountry(ownerRef: string, code: CountryCode): Promise<boolean>;
  latestRate(currency: string): Promise<Rate | null>;
  saveRate(r: Rate): Promise<void>;
  grantsSince(filter: GrantFilter, since: Date): Promise<number>;
  lastGrant(ownerRef: string, kind: GrantKind): Promise<GrantRow | null>;
  recordGrant(g: GrantRow): Promise<"saved" | "duplicate">;
  createOrder(o: ShopOrder): Promise<void>;
  getOrder(id: string): Promise<ShopOrder | null>;
  getOrderByReference(clientReference: string): Promise<ShopOrder | null>;
  /// Compare and set on `state`: false when the row is not in `expectState`.
  updateOrder(id: string, patch: OrderPatch, expectState: OrderState): Promise<boolean>;
  listOrders(ownerRef: string, limit: number): Promise<ShopOrder[]>;
  /// Escrow orders the worker may need to act on.
  openEscrowOrders(limit: number): Promise<ShopOrder[]>;
}

type OrderRow = {
  id: string; owner_ref: string; service: string; pay: string; brief: Record<string, unknown>; state: string;
  price_usd_cents: number; sample_usd_cents: number | null; currency: string | null; per_usd: string | null;
  rate_read_at: Date | null; local_amount: string | null; sample_job_id: string | null; escrow_job_id: string | null;
  client_reference: string; revisions: number; check_failures: number; deliverable_hash: string | null;
  accept_deadline: Date | null; review_deadline: Date | null; reminded_at: Date | null; change_note: string | null; refund_due_at: Date | null; created_at: Date; updated_at: Date;
};

const ORDER_COLUMNS = `id, owner_ref, service, pay, brief, state, price_usd_cents, sample_usd_cents, currency, per_usd::text,
  rate_read_at, local_amount::text, sample_job_id, escrow_job_id::text, client_reference, revisions, check_failures,
  deliverable_hash, accept_deadline, review_deadline, reminded_at, change_note, refund_due_at, created_at, updated_at`;

function orderFromRow(r: OrderRow): ShopOrder {
  return {
    id: r.id, ownerRef: r.owner_ref, service: r.service as ShopServiceKey, pay: r.pay as PayKind, brief: r.brief,
    state: r.state as OrderState, priceUsdCents: r.price_usd_cents, sampleUsdCents: r.sample_usd_cents,
    currency: r.currency, perUsd: r.per_usd === null ? null : Number(r.per_usd), rateReadAt: r.rate_read_at,
    localAmount: r.local_amount === null ? null : Number(r.local_amount), sampleJobId: r.sample_job_id,
    escrowJobId: r.escrow_job_id === null ? null : BigInt(r.escrow_job_id), clientReference: r.client_reference as `0x${string}`,
    revisions: r.revisions, checkFailures: r.check_failures, deliverableHash: r.deliverable_hash as `0x${string}` | null,
    acceptDeadline: r.accept_deadline, reviewDeadline: r.review_deadline, remindedAt: r.reminded_at,
    changeNote: r.change_note, refundDueAt: r.refund_due_at,
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

const PATCH_COLUMNS: Record<keyof OrderPatch, string> = {
  state: "state", sampleJobId: "sample_job_id", escrowJobId: "escrow_job_id", revisions: "revisions",
  checkFailures: "check_failures", deliverableHash: "deliverable_hash", acceptDeadline: "accept_deadline",
  reviewDeadline: "review_deadline", remindedAt: "reminded_at", changeNote: "change_note", refundDueAt: "refund_due_at",
};

export class PostgresShopStore implements ShopStore {
  private readonly pool: pg.Pool;
  constructor(pool: pg.Pool) {
    this.pool = pool;
  }

  async getAccount(ownerRef: string): Promise<ShopAccount | null> {
    const { rows } = await this.pool.query<{ owner_ref: string; email: string; wallet_id: string; wallet_address: string; country: string | null; created_at: Date }>(
      `select owner_ref, email, wallet_id, wallet_address, country, created_at from agon_shop_accounts where owner_ref = $1`, [ownerRef]);
    const r = rows[0];
    return r ? { ownerRef: r.owner_ref, email: r.email, walletId: r.wallet_id, walletAddress: r.wallet_address as `0x${string}`, country: r.country as CountryCode | null, createdAt: r.created_at } : null;
  }

  async upsertAccount(a: Omit<ShopAccount, "createdAt" | "country"> & { country?: CountryCode | null }): Promise<void> {
    await this.pool.query(
      `insert into agon_shop_accounts (owner_ref, email, wallet_id, wallet_address, country) values ($1, $2, $3, $4, $5)
       on conflict (owner_ref) do update set email = excluded.email, wallet_id = excluded.wallet_id, wallet_address = excluded.wallet_address,
         country = coalesce(excluded.country, agon_shop_accounts.country)`,
      [a.ownerRef, a.email, a.walletId, a.walletAddress, a.country ?? null]);
  }

  async setCountry(ownerRef: string, code: CountryCode): Promise<boolean> {
    const r = await this.pool.query(`update agon_shop_accounts set country = $2 where owner_ref = $1`, [ownerRef, code]);
    return (r.rowCount ?? 0) > 0;
  }

  async latestRate(currency: string): Promise<Rate | null> {
    const { rows } = await this.pool.query<{ currency: string; per_usd: string; read_at: Date }>(
      `select currency, per_usd::text, read_at from agon_shop_rates where currency = $1 order by read_at desc limit 1`, [currency]);
    const r = rows[0];
    return r ? { currency: r.currency, perUsd: Number(r.per_usd), readAt: r.read_at } : null;
  }

  async saveRate(r: Rate): Promise<void> {
    await this.pool.query(`insert into agon_shop_rates (currency, per_usd, read_at) values ($1, $2, $3) on conflict do nothing`, [r.currency, r.perUsd, r.readAt]);
  }

  async grantsSince(filter: GrantFilter, since: Date): Promise<number> {
    const where: string[] = ["created_at >= $1"];
    const args: unknown[] = [since];
    const add = (sql: string, v: unknown) => { args.push(v); where.push(sql.replace("?", `$${args.length}`)); };
    if (filter.email !== undefined) add("lower(email) = lower(?)", filter.email);
    if (filter.walletAddress !== undefined) add("lower(wallet_address) = lower(?)", filter.walletAddress);
    if (filter.ipRange !== undefined) add("ip_range = ?", filter.ipRange);
    if (filter.ownerRef !== undefined) add("owner_ref = ?", filter.ownerRef);
    if (filter.kind !== undefined) add("kind = ?", filter.kind);
    const { rows } = await this.pool.query<{ n: string }>(`select count(*)::text as n from agon_shop_grants where ${where.join(" and ")}`, args);
    return Number(rows[0]?.n ?? 0);
  }

  async lastGrant(ownerRef: string, kind: GrantKind): Promise<GrantRow | null> {
    const { rows } = await this.pool.query<{ id: string; owner_ref: string; email: string; wallet_address: string; ip_range: string; kind: string; amount: string; circle_tx_id: string; created_at: Date }>(
      `select id, owner_ref, email, wallet_address, ip_range, kind, amount::text, circle_tx_id, created_at
         from agon_shop_grants where owner_ref = $1 and kind = $2 order by created_at desc limit 1`, [ownerRef, kind]);
    const r = rows[0];
    return r ? { id: r.id, ownerRef: r.owner_ref, email: r.email, walletAddress: r.wallet_address as `0x${string}`, ipRange: r.ip_range, kind: r.kind as GrantKind, amount: BigInt(r.amount), circleTxId: r.circle_tx_id, createdAt: r.created_at } : null;
  }

  async recordGrant(g: GrantRow): Promise<"saved" | "duplicate"> {
    const r = await this.pool.query(
      `insert into agon_shop_grants (id, owner_ref, email, wallet_address, ip_range, kind, amount, circle_tx_id, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) on conflict do nothing`,
      [g.id, g.ownerRef, g.email, g.walletAddress, g.ipRange, g.kind, g.amount.toString(), g.circleTxId, g.createdAt]);
    return (r.rowCount ?? 0) > 0 ? "saved" : "duplicate";
  }

  async createOrder(o: ShopOrder): Promise<void> {
    await this.pool.query(
      `insert into agon_shop_orders (id, owner_ref, service, pay, brief, state, price_usd_cents, sample_usd_cents, currency, per_usd,
         rate_read_at, local_amount, sample_job_id, escrow_job_id, client_reference, revisions, check_failures, deliverable_hash,
         accept_deadline, review_deadline, reminded_at, change_note, refund_due_at, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)`,
      [o.id, o.ownerRef, o.service, o.pay, JSON.stringify(o.brief), o.state, o.priceUsdCents, o.sampleUsdCents, o.currency, o.perUsd,
        o.rateReadAt, o.localAmount, o.sampleJobId, o.escrowJobId?.toString() ?? null, o.clientReference, o.revisions, o.checkFailures,
        o.deliverableHash, o.acceptDeadline, o.reviewDeadline, o.remindedAt, o.changeNote, o.refundDueAt, o.createdAt, o.updatedAt]);
  }

  async getOrder(id: string): Promise<ShopOrder | null> {
    const { rows } = await this.pool.query<OrderRow>(`select ${ORDER_COLUMNS} from agon_shop_orders where id = $1`, [id]);
    return rows[0] ? orderFromRow(rows[0]) : null;
  }

  async getOrderByReference(clientReference: string): Promise<ShopOrder | null> {
    const { rows } = await this.pool.query<OrderRow>(`select ${ORDER_COLUMNS} from agon_shop_orders where client_reference = $1`, [clientReference]);
    return rows[0] ? orderFromRow(rows[0]) : null;
  }

  async updateOrder(id: string, patch: OrderPatch, expectState: OrderState): Promise<boolean> {
    const sets: string[] = ["updated_at = now()"];
    const args: unknown[] = [id, expectState];
    for (const [key, column] of Object.entries(PATCH_COLUMNS) as [keyof OrderPatch, string][]) {
      if (!(key in patch)) continue;
      const v = patch[key];
      args.push(typeof v === "bigint" ? v.toString() : v);
      sets.push(`${column} = $${args.length}`);
    }
    const r = await this.pool.query(`update agon_shop_orders set ${sets.join(", ")} where id = $1 and state = $2`, args);
    return (r.rowCount ?? 0) > 0;
  }

  async listOrders(ownerRef: string, limit: number): Promise<ShopOrder[]> {
    const { rows } = await this.pool.query<OrderRow>(
      `select ${ORDER_COLUMNS} from agon_shop_orders where owner_ref = $1 order by created_at desc limit $2`, [ownerRef, limit]);
    return rows.map(orderFromRow);
  }

  async openEscrowOrders(limit: number): Promise<ShopOrder[]> {
    const { rows } = await this.pool.query<OrderRow>(
      `select ${ORDER_COLUMNS} from agon_shop_orders where pay = 'escrow' and state = any($1) order by updated_at limit $2`,
      [OPEN_ESCROW_STATES, limit]);
    return rows.map(orderFromRow);
  }
}
