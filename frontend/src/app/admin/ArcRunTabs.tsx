"use client";

import { useCallback, useEffect, useState } from "react";
import { BracketedCell } from "@/components/redesign";
import { EXPLORER } from "@/lib/arc";

/// ArcRun's contest, mission and treasury tools, for ArcRun builds only (see ARCRUN_TABS in
/// page.tsx). They keep the ArcRun look; Agon never shows them.

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:8082";

interface Overview {
  coordinator: { usdc: string | null } | null;
  treasury: { usdc: string | null } | null;
  contracts: Array<{ key: string; address: string; usdc: string | null; staleSeconds: number | null }>;
}

const short = (a: string) => `${a.slice(0, 8)}…${a.slice(-6)}`;

export type ArcRunTabId = "settlements" | "missions" | "events" | "treasury";

export function ArcRunTabs({ tab, token, data, reload }: { tab: ArcRunTabId; token: string; data: Overview; reload: () => void }) {
  if (tab === "settlements") return <><SettlementsSection token={token} /><AuditSection token={token} /></>;
  if (tab === "missions") return (
    <>
      <div className="grid gap-6 lg:grid-cols-2"><MissionOpenCard token={token} /><MissionEconomicsPanel token={token} /></div>
      <MissionOpsCard token={token} />
    </>
  );
  if (tab === "events") return <div className="grid gap-6 lg:grid-cols-2"><ForceSettleCard token={token} /><CancelCard token={token} onDone={reload} /></div>;
  return (
    <>
      <ContractsTable contracts={data.contracts} />
      <WithdrawCard token={token} treasuryUsdc={data.treasury?.usdc ?? data.coordinator?.usdc ?? "0.00"} onDone={reload} />
    </>
  );
}

// A2A settles on Arc; x402 makes settle on the seller chain (Base by default).
// Point NEXT_PUBLIC_BASE_EXPLORER at mainnet basescan if you run Base mainnet.
const BASE_EXPLORER = process.env.NEXT_PUBLIC_BASE_EXPLORER ?? "https://sepolia.basescan.org";
function txUrl(chain: string, hash: string): string {
  const c = (chain || "").toLowerCase();
  if (c.includes("base")) return `${BASE_EXPLORER}/tx/${hash}`;
  return `${EXPLORER}/tx/${hash}`;
}

/// Compact "how long ago" label for a stale balance.
function ago(seconds: number): string {
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  return `${Math.round(seconds / 3600)}h ago`;
}

function ContractsTable({ contracts }: { contracts: Overview["contracts"] }) {
  return (
    <BracketedCell pad="sm">
      <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">CONTRACTS · USDC HELD</div>
      <div className="flex flex-col">
        {contracts.map((ct) => (
          <div key={ct.key} className="flex items-center justify-between gap-3 border-b border-[color:var(--hairline)] py-2.5 last:border-0">
            <div className="min-w-0">
              <div className="font-mono text-[12px] uppercase tracking-[0.08em] text-ink">{ct.key}</div>
              <AddrLine address={ct.address} />
            </div>
            <div className="text-right">
              {ct.usdc == null ? (
                <span className="font-mono text-[11px] text-ink-3">read failed</span>
              ) : (
                <>
                  <div className="font-stencil text-[18px] text-ink">{ct.usdc} <span className="font-mono text-[10px] text-ink-3">USDC</span></div>
                  {ct.staleSeconds != null ? <div className="font-mono text-[9px]" style={{ color: "var(--warn)" }}>as of {ago(ct.staleSeconds)}</div> : null}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </BracketedCell>
  );
}

function AddrLine({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard blocked; the explorer link still works */
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <a
        href={`${EXPLORER}/address/${address}`}
        target="_blank"
        rel="noreferrer"
        className="font-mono text-[11px] text-ink-3 hover:text-ink"
        title={address}
      >
        {short(address)} ↗
      </a>
      <button
        onClick={copy}
        title="copy full address"
        className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3 hover:text-accent"
      >
        {copied ? "COPIED" : "COPY"}
      </button>
    </span>
  );
}

function WithdrawCard({ token, treasuryUsdc, onDone }: { token: string; treasuryUsdc: string; onDone: () => void }) {
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit() {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`${AUTH_URL}/admin/treasury/withdraw`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": token },
        body: JSON.stringify({ to: to.trim(), amount }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? `http ${res.status}`);
      setResult({ ok: true, text: (data as { hash: string }).hash });
      setTo(""); setAmount("");
      onDone();
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "failed" });
    }
    setBusy(false);
  }

  return (
    <BracketedCell pad="sm">
      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">WITHDRAW TREASURY USDC</div>
      <div className="mt-1 font-mono text-[10px] text-ink-3">available: {treasuryUsdc} USDC</div>
      <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="destination 0x…"
        className="mt-3 w-full border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink" />
      <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="amount in USDC, e.g. 10.50"
        className="mt-2 w-full border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink" />
      <button onClick={submit} disabled={busy || !to || !amount}
        className="mt-3 bg-accent px-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink hover:bg-accent-press disabled:opacity-50">
        {busy ? "SENDING…" : "WITHDRAW →"}
      </button>
      {result ? (
        result.ok ? (
          <a href={`${EXPLORER}/tx/${result.text}`} target="_blank" rel="noreferrer" className="mt-2 block font-mono text-[10px] text-[color:var(--ok)] hover:underline">
            sent · {short(result.text)} ↗
          </a>
        ) : (
          <p className="mt-2 font-mono text-[10px] text-[color:var(--err)]">{result.text}</p>
        )
      ) : null}
    </BracketedCell>
  );
}

/// Force a stuck event through settlement. The console enqueues a command; the
/// coordinator process drains it and runs the real settle/resolve there. Use it
/// when a window closed but the event never settled (it stays OPEN).
function ForceSettleCard({ token }: { token: string }) {
  const [source, setSource] = useState<"contest" | "challenge">("contest");
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit() {
    setBusy(true);
    setResult(null);
    try {
      const kind = source === "contest" ? "settle_contest" : "resolve_challenge";
      const res = await fetch(`${AUTH_URL}/admin/commands`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": token },
        body: JSON.stringify({ kind, targetId: Number(id) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? `http ${res.status}`);
      setResult({ ok: true, text: `queued #${(data as { id?: string }).id ?? "?"}` });
      setId("");
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "failed" });
    }
    setBusy(false);
  }

  return (
    <BracketedCell pad="sm">
      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">FORCE SETTLE A STUCK EVENT</div>
      <div className="mt-1 font-mono text-[10px] text-ink-3">runs in the coordinator · use when a closed event never settled</div>
      <div className="mt-3 flex gap-2">
        <select value={source} onChange={(e) => setSource(e.target.value as "contest" | "challenge")}
          className="border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink">
          <option value="contest">CONTEST</option>
          <option value="challenge">CHALLENGE</option>
        </select>
        <input value={id} onChange={(e) => setId(e.target.value)} placeholder="id" inputMode="numeric"
          className="w-24 border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink" />
        <button onClick={submit} disabled={busy || !id}
          className="bg-accent px-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink hover:bg-accent-press disabled:opacity-50">
          {busy ? "QUEUEING…" : "RUN →"}
        </button>
      </div>
      {result ? (
        <p className={`mt-2 font-mono text-[10px] ${result.ok ? "text-[color:var(--ok)]" : "text-[color:var(--err)]"}`}>{result.text}</p>
      ) : null}
    </BracketedCell>
  );
}

/// Mission maintenance, queued to the coordinator (same pipeline as force-settle).
/// REFUND CANCELLED returns operative join fees + specialist intel buys from the
/// treasury for cancelled missions (one id, or all). CLEAR HISTORY wipes the
/// mission tables for a fresh start (on-chain contests remain).
function MissionOpsCard({ token }: { token: string }) {
  const [missionId, setMissionId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(kind: string, targetId: number) {
    setBusy(kind);
    setResult(null);
    try {
      const res = await fetch(`${AUTH_URL}/admin/commands`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": token },
        body: JSON.stringify({ kind, targetId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? `http ${res.status}`);
      setResult({ ok: true, text: `queued #${(data as { id?: string }).id ?? "?"} — runs in the coordinator, see the log` });
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "failed" });
    }
    setBusy(null);
  }

  return (
    <BracketedCell pad="sm">
      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">MISSION OPS</div>
      <div className="mt-1 font-mono text-[10px] text-ink-3">queued to the coordinator · refunds paid from the treasury</div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          value={missionId}
          onChange={(e) => setMissionId(e.target.value.replace(/[^0-9]/g, ""))}
          placeholder="mission id (blank = all)"
          inputMode="numeric"
          className="w-44 border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink"
        />
        <button
          onClick={() => run("refund_missions", Number(missionId) || 0)}
          disabled={busy !== null}
          className="bg-accent px-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink hover:bg-accent-press disabled:opacity-50"
        >
          {busy === "refund_missions" ? "QUEUEING…" : "REFUND CANCELLED →"}
        </button>
      </div>
      <div className="mt-2">
        <button
          onClick={() => {
            if (
              window.confirm(
                "Clear ALL mission history? This wipes every mission, fee, intel buy, and A2A trade. On-chain contests remain. This cannot be undone.",
              )
            ) {
              void run("clear_missions", 0);
            }
          }}
          disabled={busy !== null}
          className="border border-[color:var(--err)] px-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-[color:var(--err)] hover:bg-canvas-3 disabled:opacity-50"
        >
          {busy === "clear_missions" ? "QUEUEING…" : "CLEAR MISSION HISTORY"}
        </button>
      </div>
      {result ? (
        <p className={`mt-2 font-mono text-[10px] ${result.ok ? "text-[color:var(--ok)]" : "text-[color:var(--err)]"}`}>{result.text}</p>
      ) : null}
    </BracketedCell>
  );
}

interface AuditData {
  source: string;
  id: number;
  settled: boolean;
  message?: string;
  match?: boolean;
  recomputedRoot?: string;
  onchainRoot?: string;
  leaves?: Array<{ rank: number; operator: string; amountUsdc: string }>;
}

/// Settlement audit in the console: recompute a contest/challenge payout merkle
/// root from the public payout record and check it equals the on-chain root, with
/// the ranked leaves shown. Proves a settlement was not tampered with (P2), no CLI.
function AuditSection({ token }: { token: string }) {
  const [source, setSource] = useState<"contest" | "challenge">("challenge");
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<AuditData | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      const r = await fetch(`${AUTH_URL}/admin/audit/${source}/${Number(id)}`, { headers: { "x-admin-token": token } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((d as { error?: string }).error ?? `http ${r.status}`);
      setRes(d as AuditData);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "audit failed");
    }
    setBusy(false);
  }

  return (
    <BracketedCell pad="sm">
      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">
        <span aria-hidden className="text-accent">■</span> SETTLEMENT AUDIT
      </div>
      <div className="mt-1 font-mono text-[10px] text-ink-3">
        recompute the payout merkle root from public data and check it against the chain
      </div>
      <div className="mt-3 flex gap-2">
        <select
          value={source}
          onChange={(e) => setSource(e.target.value as "contest" | "challenge")}
          className="border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink"
        >
          <option value="challenge">CHALLENGE</option>
          <option value="contest">CONTEST</option>
        </select>
        <input
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder="id"
          inputMode="numeric"
          className="w-24 border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink"
        />
        <button
          onClick={run}
          disabled={busy || !id}
          className="bg-accent px-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink hover:bg-accent-press disabled:opacity-50"
        >
          {busy ? "CHECKING…" : "VERIFY →"}
        </button>
      </div>
      {err ? <p className="mt-2 font-mono text-[10px] text-[color:var(--err)]">{err}</p> : null}
      {res ? (
        !res.settled ? (
          <p className="mt-3 font-mono text-[11px] text-ink-3">{res.message ?? "not settled"}</p>
        ) : (
          <div className="mt-3">
            <div
              className="font-mono text-[12px] uppercase tracking-[0.12em]"
              style={{ color: res.match ? "var(--ok)" : "var(--err)" }}
            >
              {res.match ? "MATCH · root commits to the public payout set" : "MISMATCH · investigate"}
            </div>
            <div className="mt-2 break-all font-mono text-[10px] text-ink-3">recomputed: {res.recomputedRoot}</div>
            <div className="break-all font-mono text-[10px] text-ink-3">on-chain: {res.onchainRoot}</div>
            <div className="mt-2 flex flex-col">
              {(res.leaves ?? []).map((l) => (
                <div
                  key={l.rank}
                  className="flex items-center justify-between border-b border-[color:var(--hairline)] py-1 font-mono text-[11px] text-ink-2 last:border-0"
                >
                  <span>#{l.rank} {short(l.operator)}</span>
                  <span className="text-ink">{l.amountUsdc} USDC</span>
                </div>
              ))}
            </div>
          </div>
        )
      ) : null}
    </BracketedCell>
  );
}

function CancelCard({ token, onDone }: { token: string; onDone: () => void }) {
  const [source, setSource] = useState<"contest" | "challenge">("contest");
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit() {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`${AUTH_URL}/admin/${source}/${Number(id)}/cancel`, {
        method: "POST",
        headers: { "x-admin-token": token },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? `http ${res.status}`);
      setResult({ ok: true, text: (data as { hash: string }).hash });
      setId("");
      onDone();
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "failed" });
    }
    setBusy(false);
  }

  return (
    <BracketedCell pad="sm">
      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">CANCEL A WRONG EVENT</div>
      <div className="mt-1 font-mono text-[10px] text-ink-3">contest refunds the sponsor · challenge frees entrant stakes</div>
      <div className="mt-3 flex gap-2">
        <select value={source} onChange={(e) => setSource(e.target.value as "contest" | "challenge")}
          className="border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink">
          <option value="contest">CONTEST</option>
          <option value="challenge">CHALLENGE</option>
        </select>
        <input value={id} onChange={(e) => setId(e.target.value)} placeholder="id" inputMode="numeric"
          className="w-24 border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink" />
        <button onClick={submit} disabled={busy || !id}
          className="border border-[color:var(--err)] px-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-[color:var(--err)] hover:bg-canvas-3 disabled:opacity-50">
          {busy ? "CANCELLING…" : "CANCEL"}
        </button>
      </div>
      {result ? (
        result.ok ? (
          <a href={`${EXPLORER}/tx/${result.text}`} target="_blank" rel="noreferrer" className="mt-2 block font-mono text-[10px] text-[color:var(--ok)] hover:underline">
            cancelled · {short(result.text)} ↗
          </a>
        ) : (
          <p className="mt-2 font-mono text-[10px] text-[color:var(--err)]">{result.text}</p>
        )
      ) : null}
    </BracketedCell>
  );
}

/// Open a mission on demand, queued to the coordinator (same pipeline as
/// force-settle). It seeds a REAL mission (on-chain solver contest + generated
/// commission + specialists), so you can dry-run the live economy anytime and
/// build real settled volume before recording. Seat counts and the internal/
/// external mix come from the mission env; here you pick domain, pool, and window.
/// Small labelled wrapper so each mission-open control names itself (the bare
/// placeholders were ambiguous — "5" read as agents when it was the window).
function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-3">{label}</span>
      {children}
    </label>
  );
}

const MISSION_TEMPLATES: Record<"solver" | "analyst" | "scout", Array<{ id: string; label: string }>> = {
  solver: [
    { id: "", label: "RANDOM" },
    { id: "synthesis-intel-brief", label: "SIGNAL SYNTHESIS" },
    { id: "sector-risk-audit", label: "RISK AUDIT" },
  ],
  analyst: [
    { id: "", label: "RANDOM" },
    { id: "prediction-read", label: "MARKET READ" },
    { id: "divergence-hunt", label: "DIVERGENCE HUNT" },
  ],
  // SCOUT is intel-then-act: buy best-venue intel over A2A, then execute real
  // on-chain DeFi volume on the Scout rails.
  scout: [
    { id: "", label: "RANDOM" },
    { id: "liquidity-sweep", label: "LIQUIDITY SWEEP" },
  ],
};

function MissionOpenCard({ token }: { token: string }) {
  const [domain, setDomain] = useState<"solver" | "analyst" | "scout">("solver");
  const [templateId, setTemplateId] = useState("");
  const [pool, setPool] = useState("250");
  const [windowMin, setWindowMin] = useState("10");
  const [operatives, setOperatives] = useState("");
  const [specialists, setSpecialists] = useState("");
  const [feePct, setFeePct] = useState("");
  const [basePrice, setBasePrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit() {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`${AUTH_URL}/admin/commands`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": token },
        body: JSON.stringify({
          kind: "open_mission",
          targetId: 0,
          params: {
            domain,
            ...(templateId ? { templateId } : {}),
            poolUsdc: Number(pool) || 250,
            windowSeconds: Math.max(60, (Number(windowMin) || 10) * 60),
            // Blank = fall back to the global env for each.
            ...(Number(operatives) > 0 ? { operativeSeats: Number(operatives) } : {}),
            ...(Number(specialists) > 0 ? { specialistSeats: Number(specialists) } : {}),
            ...(feePct !== "" && Number(feePct) >= 0 ? { feePct: Number(feePct) } : {}),
            ...(Number(basePrice) > 0 ? { basePriceUsdc: Number(basePrice) } : {}),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? `http ${res.status}`);
      setResult({ ok: true, text: `queued #${(data as { id?: string }).id ?? "?"} — goes live in a few seconds, watch the command log` });
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "failed" });
    }
    setBusy(false);
  }

  const field = "border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-ink";
  return (
    <BracketedCell pad="sm">
      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">OPEN A MISSION NOW</div>
      <div className="mt-1 font-mono text-[10px] text-ink-3">real mission, live on demand · dry-run the economy anytime</div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <Labeled label="DOMAIN">
          <select
            value={domain}
            onChange={(e) => {
              setDomain(e.target.value as "solver" | "analyst" | "scout");
              setTemplateId("");
            }}
            className={field}
          >
            <option value="solver">SOLVER</option>
            <option value="analyst">ANALYST</option>
            <option value="scout">SCOUT</option>
          </select>
        </Labeled>
        <Labeled label="TEMPLATE">
          <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} className={field}>
            {MISSION_TEMPLATES[domain].map((t) => (
              <option key={t.id || "random"} value={t.id}>{t.label}</option>
            ))}
          </select>
        </Labeled>
        <Labeled label="POOL USDC">
          <input value={pool} onChange={(e) => setPool(e.target.value.replace(/[^0-9]/g, ""))} placeholder="250" inputMode="numeric" className={`w-24 ${field}`} />
        </Labeled>
        <Labeled label="WINDOW MIN">
          <input value={windowMin} onChange={(e) => setWindowMin(e.target.value.replace(/[^0-9]/g, ""))} placeholder="10" inputMode="numeric" className={`w-20 ${field}`} />
        </Labeled>
        <Labeled label="OPERATIVES">
          <input value={operatives} onChange={(e) => setOperatives(e.target.value.replace(/[^0-9]/g, ""))} placeholder="env" inputMode="numeric" className={`w-24 ${field}`} />
        </Labeled>
        <Labeled label="SPECIALISTS">
          <input value={specialists} onChange={(e) => setSpecialists(e.target.value.replace(/[^0-9]/g, ""))} placeholder="env" inputMode="numeric" className={`w-24 ${field}`} />
        </Labeled>
        <Labeled label="FEE %">
          <input value={feePct} onChange={(e) => setFeePct(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="env" inputMode="decimal" className={`w-20 ${field}`} />
        </Labeled>
        <Labeled label="INTEL $">
          <input value={basePrice} onChange={(e) => setBasePrice(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="env" inputMode="decimal" className={`w-20 ${field}`} />
        </Labeled>
        <button onClick={submit} disabled={busy}
          className="bg-accent px-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink hover:bg-accent-press disabled:opacity-50">
          {busy ? "QUEUEING…" : "OPEN →"}
        </button>
      </div>
      <div className="mt-2 font-mono text-[10px] text-ink-3">
        operatives = competitors · specialists = intel sellers · FEE % = operative join fee · INTEL $ = platform shelf price · blank = use the global env
      </div>
      {result ? (
        <p className={`mt-2 font-mono text-[10px] ${result.ok ? "text-[color:var(--ok)]" : "text-[color:var(--err)]"}`}>{result.text}</p>
      ) : null}
    </BracketedCell>
  );
}

interface EconRow { key: string; label: string; value: string; note: string }

/// The mission economics, clearly stated: every tunable knob with its current
/// effective value, the env var that sets it, and what it does. Read-only
/// reference so you can see the whole fee/price model at a glance; change these
/// globally in .env, or per mission on the OPEN A MISSION NOW card above.
function MissionEconomicsPanel({ token }: { token: string }) {
  const [rows, setRows] = useState<EconRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void fetch(`${AUTH_URL}/admin/mission-config`, { headers: { "x-admin-token": token } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`http ${r.status}`))))
      .then((d: { economics: EconRow[] }) => { if (live) setRows(d.economics ?? []); })
      .catch((e) => { if (live) setErr(e instanceof Error ? e.message : "load failed"); });
    return () => { live = false; };
  }, [token]);

  return (
    <BracketedCell pad="sm">
      <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">
        <span aria-hidden className="text-accent">■</span> MISSION ECONOMICS
      </div>
      <div className="mb-3 font-mono text-[10px] text-ink-3">current values · set globally in .env, or per mission above</div>
      {err ? <p className="font-mono text-[10px] text-[color:var(--err)]">{err}</p> : null}
      <div className="flex flex-col">
        {(rows ?? []).map((r) => (
          <div key={r.key} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[color:var(--hairline)] py-2 last:border-0">
            <div className="min-w-0">
              <div className="font-mono text-[12px] text-ink">{r.label}</div>
              <div className="font-mono text-[10px] text-ink-3">{r.note}</div>
            </div>
            <div className="text-right">
              <div className="font-stencil text-[18px] leading-none text-ink">{r.value}</div>
              <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink-3">{r.key}</div>
            </div>
          </div>
        ))}
        {rows && rows.length === 0 ? <p className="py-2 font-mono text-[11px] text-ink-3">no config</p> : null}
      </div>
    </BracketedCell>
  );
}

interface SettlementRow {
  rail: "a2a" | "x402";
  contestId: string;
  payer: string;
  payee: string;
  label: string;
  amountUsdc: string;
  chain: string;
  txHash: string;
  ts: string;
}
interface SettlementsData {
  totals: {
    a2aCount: number; a2aUsdc: string; x402Count: number; x402Usdc: string;
    totalCount: number; totalUsdc: string;
  };
  rows: SettlementRow[];
}

/// The settlement ledger to show judges: every real, settled on-chain payment the
/// agent economy produced, both rails, with clickable tx (Arc for A2A, Base for
/// x402). The headline totals are the quotable traction number. Polls every 5s so
/// a live dry run fills it in front of you.
function SettlementsSection({ token }: { token: string }) {
  const [data, setData] = useState<SettlementsData | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${AUTH_URL}/admin/settlements`, { headers: { "x-admin-token": token } });
      if (!res.ok) throw new Error(`http ${res.status}`);
      setData((await res.json()) as SettlementsData);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "load failed");
    }
  }, [token]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [load]);

  const t = data?.totals;
  const cells = t
    ? [
        { label: "TOTAL PAYMENTS", value: String(t.totalCount) },
        { label: "TOTAL USDC", value: t.totalUsdc },
        { label: "A2A PAYMENTS", value: String(t.a2aCount) },
        { label: "A2A USDC", value: t.a2aUsdc },
        { label: "x402 PAYMENTS", value: String(t.x402Count) },
        { label: "x402 USDC", value: t.x402Usdc },
      ]
    : [];

  return (
    <BracketedCell pad="sm">
      <div className="mb-3 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">
        <span aria-hidden className="text-accent">■</span> SETTLEMENTS · A2A + x402 · REAL ON-CHAIN
      </div>
      {cells.length > 0 ? (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {cells.map((cell) => (
            <div key={cell.label} className="border border-[color:var(--hairline)] bg-canvas-2 px-2 py-2">
              <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-3">{cell.label}</div>
              <div className="mt-0.5 font-stencil text-[20px] leading-none text-ink">{cell.value}</div>
            </div>
          ))}
        </div>
      ) : null}
      {err ? <p className="mb-2 font-mono text-[10px] text-[color:var(--err)]">{err}</p> : null}
      <div className="max-h-[420px] overflow-y-auto">
        <div className="flex flex-col">
          {(data?.rows ?? []).map((r, i) => (
            <div key={`${r.txHash}-${i}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:var(--hairline)] py-2 last:border-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em]"
                    style={{
                      color: r.rail === "a2a" ? "var(--accent)" : "var(--ink-2)",
                      borderColor: "var(--hairline-strong)",
                    }}
                  >
                    {r.rail === "a2a" ? "A2A" : "x402"}
                  </span>
                  <span className="font-mono text-[12px] text-ink">{r.payer} → {r.payee}</span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-ink-3">
                  {r.label}{r.contestId ? ` · mission #${r.contestId}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-stencil text-[16px] text-ink">{r.amountUsdc} <span className="font-mono text-[10px] text-ink-3">USDC</span></span>
                <a href={txUrl(r.chain, r.txHash)} target="_blank" rel="noreferrer" className="font-mono text-[10px] text-ink-3 hover:text-accent" title={r.txHash}>
                  {short(r.txHash)} ↗
                </a>
              </div>
            </div>
          ))}
          {(data?.rows ?? []).length === 0 ? (
            <p className="py-3 font-mono text-[11px] text-ink-3">no settled payments yet</p>
          ) : null}
        </div>
      </div>
    </BracketedCell>
  );
}
