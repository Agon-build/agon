import type { Address } from "viem";

import { formatUsdc } from "../payments/bargain.ts";
import type { Job, JobPayment } from "../payments/types.ts";

export type StageAlert = { fingerprint: string; severity: "warning" | "critical"; title: string; body: string; href?: string };
export interface MonitorStore {
  stuckPaying(olderThan: Date): Promise<Job[]>;
  failedRefunds(since: Date): Promise<JobPayment[]>;
  recentJobs(limit: number): Promise<Job[]>;
}

const MINUTE = 60_000;
/// Share of the disk left free below which the operator is warned, and below which it is critical.
export const DISK_WARNING_SHARE = 0.2;
export const DISK_CRITICAL_SHARE = 0.08;

export async function checkStage(deps: {
  store: MonitorStore;
  wallets: { label: string; address: Address; floor: bigint }[];
  balanceOf: (a: Address) => Promise<bigint | null>;
  lastCommitAt: () => Promise<Date | null>;
  /** When the running Arena season ends; past it, commits stop by design. */
  seasonEndsAt?: Date | null;
  /** Free and total bytes on the disk the database and Docker share; null when it cannot be read. */
  disk?: () => Promise<{ free: number; total: number } | null>;
  siteUrl: string;
  now: () => Date;
}): Promise<StageAlert[]> {
  const now = deps.now().getTime();
  const alerts: StageAlert[] = [];
  // A full disk stopped Postgres and every Agon service on 23 Oct and 14 Nov 2026.
  const disk = deps.disk ? await deps.disk().catch(() => null) : null;
  if (disk && disk.total > 0) {
    const share = disk.free / disk.total;
    const gb = (bytes: number) => (bytes / 1_000_000_000).toFixed(1);
    if (share < DISK_CRITICAL_SHARE) {
      alerts.push({ fingerprint: "stage:disk-critical", severity: "critical", title: "The server disk is almost full", body: `${gb(disk.free)} GB free of ${gb(disk.total)} GB. When it fills, the database stops and Agon goes down. Free space now: remove unused Docker images and build cache.` });
    } else if (share < DISK_WARNING_SHARE) {
      alerts.push({ fingerprint: "stage:disk-low", severity: "warning", title: "The server disk is running low", body: `${gb(disk.free)} GB free of ${gb(disk.total)} GB. Remove unused Docker images and build cache before it fills.` });
    }
  }
  for (const job of await deps.store.stuckPaying(new Date(now - 5 * MINUTE))) {
    alerts.push({
      fingerprint: `stage:payment-unknown:${job.jobId}`, severity: "warning", title: "Payment outcome unknown for over 5 minutes",
      body: `${job.providerLabel} job ${job.jobId} is still paying (trace ${job.traceId}). Reconciliation checks the chain every 5 minutes.`, href: `${deps.siteUrl}/r/${job.rootId}`,
    });
  }
  for (const p of await deps.store.failedRefunds(new Date(now - 24 * 60 * MINUTE))) {
    alerts.push({
      fingerprint: `stage:refund-failed:${p.idempotencyKey}`, severity: "critical", title: "A refund failed",
      body: `Refund of ${formatUsdc(p.amount)} USDC to ${p.payee} for job ${p.jobId} did not go through. Send it by hand from the lead wallet and record the transaction.`,
      href: `${deps.siteUrl}/r/${p.jobId}`,
    });
  }
  for (const w of deps.wallets) {
    const balance = await deps.balanceOf(w.address).catch(() => null);
    if (balance === null) alerts.push({ fingerprint: `stage:balance-unreadable:${w.label}`, severity: "warning", title: `Cannot read the ${w.label} balance`, body: `Balance read failed for ${w.address}. Check the Arc RPC.` });
    else if (balance < w.floor) alerts.push({ fingerprint: `stage:low-balance:${w.label}`, severity: "warning", title: `${w.label} wallet is below its floor`, body: `${formatUsdc(balance)} USDC left at ${w.address}; the floor is ${formatUsdc(w.floor)} USDC.` });
  }
  if (deps.seasonEndsAt && now > deps.seasonEndsAt.getTime()) {
    alerts.push({
      fingerprint: "stage:season-ended", severity: "warning", title: "The Arena season has ended",
      body: `It ended at ${deps.seasonEndsAt.toISOString()} and no new season is running. Set the next one with AGON_SEASON_ID, AGON_SEASON_STARTS_AT and AGON_SEASON_ENDS_AT. To hand over with no gap next time, set AGON_SEASON_NEXT_ID and AGON_SEASON_NEXT_ENDS_AT before a season ends.`,
      href: `${deps.siteUrl}/arena/season-1`,
    });
    return alerts;
  }
  const last = await deps.lastCommitAt().catch(() => null);
  if (last && now - last.getTime() > 6 * 60 * MINUTE) {
    alerts.push({ fingerprint: "stage:leaderboard-stale", severity: "warning", title: "Season 1 leaderboard is older than 6 hours", body: `The last Season commit on Arc was at ${last.toISOString()}.`, href: `${deps.siteUrl}/arena/season-1` });
  }
  return alerts;
}

export function startStageMonitor(deps: {
  check: () => Promise<StageAlert[]>;
  raise: (a: StageAlert) => Promise<void>;
  resolve: (fingerprint: string) => Promise<void>;
  intervalMs: number;
  log?: (m: string) => void;
}): { tick(): Promise<void>; stop(): void } {
  let active = new Set<string>();
  const tick = async () => {
    try {
      const alerts = await deps.check();
      const current = new Set(alerts.map((a) => a.fingerprint));
      for (const a of alerts) if (!active.has(a.fingerprint)) await deps.raise(a);
      for (const f of active) if (!current.has(f)) await deps.resolve(f);
      active = current;
    } catch (error) {
      deps.log?.(`stage monitor failed: ${(error as Error).message}`);
    }
  };
  const timer = setInterval(() => void tick(), deps.intervalMs);
  timer.unref?.();
  return { tick, stop: () => clearInterval(timer) };
}
