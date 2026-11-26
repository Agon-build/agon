import type { CountryCode } from "../../src/agon/shop/countries.ts";
import type { Rate } from "../../src/agon/shop/money.ts";
import type { OrderState } from "../../src/agon/shop/orders.ts";
import { OPEN_ESCROW_STATES, type GrantFilter, type GrantKind, type GrantRow, type OrderPatch, type ShopAccount, type ShopOrder, type ShopStore } from "../../src/agon/shop/store.ts";

/// The shop store in memory, with the same rules as the Postgres one.
export class MemoryShopStore implements ShopStore {
  accounts = new Map<string, ShopAccount>();
  rates: Rate[] = [];
  grants: GrantRow[] = [];
  orders = new Map<string, ShopOrder>();
  now: () => Date;
  constructor(now: () => Date = () => new Date()) {
    this.now = now;
  }

  async getAccount(ownerRef: string) { return this.accounts.get(ownerRef) ?? null; }
  async upsertAccount(a: Omit<ShopAccount, "createdAt" | "country"> & { country?: CountryCode | null }) {
    const old = this.accounts.get(a.ownerRef);
    this.accounts.set(a.ownerRef, { ...a, country: a.country ?? old?.country ?? null, createdAt: old?.createdAt ?? this.now() });
  }
  async setCountry(ownerRef: string, code: CountryCode) {
    const a = this.accounts.get(ownerRef);
    if (!a) return false;
    a.country = code;
    return true;
  }
  async latestRate(currency: string) {
    const list = this.rates.filter((r) => r.currency === currency).sort((x, y) => y.readAt.getTime() - x.readAt.getTime());
    return list[0] ?? null;
  }
  async saveRate(r: Rate) {
    if (!this.rates.some((x) => x.currency === r.currency && x.readAt.getTime() === r.readAt.getTime())) this.rates.push(r);
  }
  async grantsSince(f: GrantFilter, since: Date) {
    const lc = (s: string) => s.toLowerCase();
    return this.grants.filter((g) => g.createdAt >= since
      && (f.email === undefined || lc(g.email) === lc(f.email))
      && (f.walletAddress === undefined || lc(g.walletAddress) === lc(f.walletAddress))
      && (f.ipRange === undefined || g.ipRange === f.ipRange)
      && (f.ownerRef === undefined || g.ownerRef === f.ownerRef)
      && (f.kind === undefined || g.kind === f.kind)).length;
  }
  async lastGrant(ownerRef: string, kind: GrantKind) {
    const list = this.grants.filter((g) => g.ownerRef === ownerRef && g.kind === kind).sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime());
    return list[0] ?? null;
  }
  async recordGrant(g: GrantRow) {
    const lc = (s: string) => s.toLowerCase();
    if (this.grants.some((x) => x.id === g.id)) return "duplicate" as const;
    if (g.kind === "first" && this.grants.some((x) => x.kind === "first" && (lc(x.email) === lc(g.email) || lc(x.walletAddress) === lc(g.walletAddress)))) return "duplicate" as const;
    this.grants.push(g);
    return "saved" as const;
  }
  async createOrder(o: ShopOrder) {
    if (this.orders.has(o.id) || [...this.orders.values()].some((x) => x.clientReference === o.clientReference)) throw new Error("duplicate order");
    this.orders.set(o.id, { ...o });
  }
  async getOrder(id: string) { const o = this.orders.get(id); return o ? { ...o } : null; }
  async getOrderByReference(ref: string) { const o = [...this.orders.values()].find((x) => x.clientReference === ref); return o ? { ...o } : null; }
  async updateOrder(id: string, patch: OrderPatch, expectState: OrderState) {
    const o = this.orders.get(id);
    if (!o || o.state !== expectState) return false;
    this.orders.set(id, { ...o, ...patch, updatedAt: this.now() });
    return true;
  }
  async listOrders(ownerRef: string, limit: number) {
    return [...this.orders.values()].filter((o) => o.ownerRef === ownerRef).sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime()).slice(0, limit).map((o) => ({ ...o }));
  }
  async openEscrowOrders(limit: number) {
    return [...this.orders.values()].filter((o) => o.pay === "escrow" && OPEN_ESCROW_STATES.includes(o.state)).slice(0, limit).map((o) => ({ ...o }));
  }
}
