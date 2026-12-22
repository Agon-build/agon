import { ended, OPEN_STATES, TEXT_KEPT_MS, type ModelPatch, type ModelRequest, type ModelState, type ModelStore, type StartInput, type StartResult } from "../../src/agon/models/store.ts";

/// Behaviour-compatible stand-in for PostgresModelStore. Keep it in step with
/// models-store.test.ts, which runs against both.
export class MemoryModelStore implements ModelStore {
  rows = new Map<string, ModelRequest>();

  async insertQuote(r: ModelRequest) { this.rows.set(r.id, { ...r }); }
  async get(id: string) { const r = this.rows.get(id); return r ? { ...r } : null; }
  async listByOwner(ownerRef: string, limit: number) {
    return [...this.rows.values()].filter((r) => r.ownerRef === ownerRef && r.state !== "quoted" && r.state !== "expired")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit).map((r) => ({ ...r }));
  }
  async start(i: StartInput): Promise<StartResult> {
    const r = this.rows.get(i.id);
    if (!r || r.ownerRef !== i.ownerRef) return "not_found";
    if (r.state === "expired" || (r.state === "quoted" && r.quoteExpiresAt <= i.now)) return "expired";
    if (r.state !== "quoted") return "already";
    const day = new Date(`${i.now.toISOString().slice(0, 10)}T00:00:00Z`);
    const all = [...this.rows.values()];
    if (all.some((o) => o.walletRef === r.walletRef && o.network === r.network && OPEN_STATES.includes(o.state))) return "busy";
    if (all.filter((o) => o.ownerRef === i.ownerRef && o.state === "not_charged" && o.dispatchedAt && o.dispatchedAt >= day).length >= i.unchargedLimit) return "uncharged_limit";
    if (all.reduce((sum, o) => (o.startedAt && o.startedAt >= day ? sum + o.providerCost : sum), 0n) + i.worstCase > i.dailyProviderCost) return "provider_budget";
    Object.assign(r, { state: "reserved", startedAt: i.now, updatedAt: i.now, providerCost: i.worstCase });
    return "started";
  }
  async advance(id: string, from: readonly ModelState[], to: ModelState, patch: ModelPatch, now: Date) {
    const r = this.rows.get(id);
    if (!r || !from.includes(r.state)) return false;
    Object.assign(r, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)), { state: to, updatedAt: now });
    if (ended(to)) Object.assign(r, { payment: null, finishedAt: now });
    return true;
  }
  async open(limit: number) {
    return [...this.rows.values()].filter((r) => OPEN_STATES.includes(r.state)).sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime()).slice(0, limit).map((r) => ({ ...r }));
  }
  async tidy(now: Date) {
    let expired = 0, erased = 0;
    for (const r of this.rows.values()) {
      if (r.state === "quoted" && r.quoteExpiresAt <= now) { Object.assign(r, { state: "expired", text: null, updatedAt: now }); expired++; }
      else if (ended(r.state) && now.getTime() - r.createdAt.getTime() > TEXT_KEPT_MS && (r.text !== null || r.reply !== null)) { Object.assign(r, { text: null, reply: null, updatedAt: now }); erased++; }
    }
    return { expired, erased };
  }
}
