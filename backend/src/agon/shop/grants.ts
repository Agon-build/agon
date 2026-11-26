/// Test money for new shop accounts. Arc Testnet only: nothing here is real.
/// The transfer goes from Agon's shop treasury wallet (AGON_SHOP_TREASURY_WALLET_ID)
/// through Circle; Circle's idempotency key makes a retried send land once.

import { randomUUID } from "node:crypto";
import { isIP } from "node:net";

import { stableUuid } from "../playground/seasons/committer.ts";
import type { GrantKind, ShopStore } from "./store.ts";

export type GrantCaps = { firstBaseUnits: bigint; dailyBaseUnits: bigint; perIpRangePerDay: number; sitePerDay: number };
export type GrantResult =
  | { kind: "sent"; amount: bigint }
  | { kind: "refused"; reason: "already" | "ip_cap" | "site_cap" | "treasury" | "too_soon"; nextAt: Date | null };
export type GrantAsk = { ownerRef: string; email: string; walletAddress: `0x${string}`; ip: string };
export type Transfer = (to: `0x${string}`, amount: bigint, idempotencyKey: string) => Promise<{ id: string }>;

const DAY_MS = 24 * 3_600_000;

const positiveBig = (v: string | undefined, d: bigint) => (v && /^[1-9]\d*$/.test(v) ? BigInt(v) : d);
const positiveInt = (v: string | undefined, d: number) => (v && /^[1-9]\d*$/.test(v) ? Number(v) : d);

export function grantCapsFrom(env: NodeJS.ProcessEnv): GrantCaps {
  return {
    firstBaseUnits: positiveBig(env.AGON_SHOP_GRANT_FIRST, 20_000_000n),
    dailyBaseUnits: positiveBig(env.AGON_SHOP_GRANT_DAILY, 10_000_000n),
    perIpRangePerDay: positiveInt(env.AGON_SHOP_GRANT_IP_PER_DAY, 2),
    sitePerDay: positiveInt(env.AGON_SHOP_GRANT_SITE_PER_DAY, 200),
  };
}

/// IPv4 by /24, IPv6 by /48. Anything else counts as one shared "unknown" range.
export function ipRangeOf(ip: string): string {
  const raw = ip.trim().replace(/^::ffff:/i, "");
  if (isIP(raw) === 4) return `${raw.split(".").slice(0, 3).join(".")}.0/24`;
  if (isIP(raw) === 6) {
    const [head = "", tail = ""] = raw.split("::");
    const left = head ? head.split(":") : [];
    const right = tail ? tail.split(":") : [];
    const groups = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
    return `${groups.slice(0, 3).map((g) => g.toLowerCase().replace(/^0+(?=.)/, "")).join(":")}::/48`;
  }
  return "unknown";
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export function createGrants(deps: { store: ShopStore; transfer: Transfer | null; caps: GrantCaps; now: () => Date }) {
  async function send(a: GrantAsk, kind: GrantKind, amount: bigint, key: string): Promise<GrantResult> {
    if (!deps.transfer) return { kind: "refused", reason: "treasury", nextAt: null };
    let tx: { id: string };
    try {
      tx = await deps.transfer(a.walletAddress, amount, key);
    } catch {
      return { kind: "refused", reason: "treasury", nextAt: null };
    }
    const saved = await deps.store.recordGrant({
      id: randomUUID(), ownerRef: a.ownerRef, email: a.email, walletAddress: a.walletAddress, ipRange: ipRangeOf(a.ip),
      kind, amount, circleTxId: tx.id, createdAt: deps.now(),
    });
    if (saved === "duplicate") {
      console.warn(`[shop] grant ${kind} for ${a.ownerRef} was sent (${tx.id}) but a grant already existed`);
      return { kind: "refused", reason: "already", nextAt: null };
    }
    return { kind: "sent", amount };
  }

  async function siteFull(now: Date) {
    return (await deps.store.grantsSince({}, new Date(now.getTime() - DAY_MS))) >= deps.caps.sitePerDay;
  }

  return {
    async first(a: GrantAsk): Promise<GrantResult> {
      const now = deps.now();
      const ever = new Date(0);
      if ((await deps.store.grantsSince({ email: a.email, kind: "first" }, ever)) > 0
        || (await deps.store.grantsSince({ walletAddress: a.walletAddress, kind: "first" }, ever)) > 0
        || (await deps.store.grantsSince({ ownerRef: a.ownerRef, kind: "first" }, ever)) > 0) {
        return { kind: "refused", reason: "already", nextAt: null };
      }
      const dayAgo = new Date(now.getTime() - DAY_MS);
      if ((await deps.store.grantsSince({ ipRange: ipRangeOf(a.ip), kind: "first" }, dayAgo)) >= deps.caps.perIpRangePerDay) {
        return { kind: "refused", reason: "ip_cap", nextAt: null };
      }
      if (await siteFull(now)) return { kind: "refused", reason: "site_cap", nextAt: null };
      return send(a, "first", deps.caps.firstBaseUnits, stableUuid(`agon-shop-grant:first:${a.ownerRef}`));
    },

    async daily(a: GrantAsk): Promise<GrantResult> {
      const now = deps.now();
      const last = await deps.store.lastGrant(a.ownerRef, "daily");
      if (last && now.getTime() - last.createdAt.getTime() < DAY_MS) {
        return { kind: "refused", reason: "too_soon", nextAt: new Date(last.createdAt.getTime() + DAY_MS) };
      }
      if (await siteFull(now)) return { kind: "refused", reason: "site_cap", nextAt: null };
      return send(a, "daily", deps.caps.dailyBaseUnits, stableUuid(`agon-shop-grant:daily:${a.ownerRef}:${dayKey(now)}`));
    },
  };
}
