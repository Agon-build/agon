"use client";
import { useCallback, useEffect, useState } from "react";

import { AccountIcon } from "@/components/r2/AccountIcons";
import { Arrow, R2Button, R2Copy, R2Field, R2Inline, R2Notice, R2Row, R2Section } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { ACCESS_LEVELS, BUDGET_CATEGORY_OPTIONS, BUDGET_DEFAULTS, EXPIRY_DAYS, budgetLine, budgetRequest, setupSnippets, tokenSnippets, type BudgetCategory } from "@/lib/agon/access-setup";
import { disconnectConnection, listConnections, type Connection } from "@/lib/agon/connect-api";
import { LEVELS } from "@/lib/agon/connect-view";
import { createToken, listTokens, revokeToken, type TokenRow } from "@/lib/agon/builder-api";
import { MCP_URL } from "@/lib/agon/docs-content";
import { StageApiError } from "@/lib/agon/stage";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "never");
const MUTED = "text-[13px] leading-[18px] text-[color:var(--r2-muted)]";
const RADIO = "size-6 shrink-0 accent-[color:var(--r2-action)]";

/// Setup text for one client at a time, with Copy.
function Snippets({ items, label }: { items: { label: string; code: string }[]; label: string }) {
  const [open, setOpen] = useState(0);
  const code = items[open]!.code;
  return (
    <div>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {items.map((s, i) => (
          <button key={s.label} type="button" aria-pressed={open === i} onClick={() => setOpen(i)}
            className={`r2-press min-h-11 rounded-[12px] border px-3 text-[15px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] ${open === i ? "border-[color:var(--r2-action)] bg-[color:var(--r2-accent-surface)] text-ink" : "border-[color:var(--r2-edge)] text-[color:var(--r2-muted)]"}`}>{s.label}</button>
        ))}
      </div>
      <div className="mt-3 rounded-[20px] bg-[color:var(--r2-soft)] p-5">
        <pre className="whitespace-pre-wrap font-mono text-[13px] leading-[20px] text-ink [overflow-wrap:anywhere]">{code}</pre>
        <div className="-ml-2 mt-1"><R2Copy key={code} text={code} label="Copy setup" /></div>
      </div>
    </div>
  );
}

/// Account, Connected apps (frame access 41:3789): the apps you approved on the Connect
/// page with Disconnect, one-line setup, and personal tokens for agents without a browser.
export function AgentAccess() {
  const [connections, setConnections] = useState<Connection[] | null | "error">(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A failed load is never shown as "No apps connected".
  const load = useCallback(() => { void listConnections().then((r) => setConnections(r.connections)).catch(() => setConnections("error")); }, []);
  useEffect(load, [load]);

  return (
    <>
      {connections === null ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading your apps.</p>
        : connections === "error" ? <R2Notice tone="attention" title="Your apps could not be loaded" role="alert">Any app you connected still has its access. Try again in a moment.</R2Notice>
          : connections.length === 0 ? <R2Notice tone="waiting" title="No apps connected">When you grant access, check the app name, permissions and spending limit first.</R2Notice>
            : connections.map((c) => (
              <R2Row key={c.id} icon={<AccountIcon name="layers" />} title={c.clientName}
                detail={`${LEVELS.find((l) => l.level === c.level)?.label ?? c.level}  ·  Connected ${day(c.createdAt)}  ·  Last used ${day(c.lastUsedAt)}`}
                trailing={<R2Inline danger={confirming === c.id} onClick={() => {
                  if (confirming !== c.id) { setConfirming(c.id); return; }
                  setConfirming(null);
                  setError(null);
                  void disconnectConnection(c.id).then(load).catch(() => setError("That did not go through. Try again."));
                }}>{confirming === c.id ? "Disconnect now?" : "Disconnect"}</R2Inline>} />
            ))}
      {error ? <p role="alert" className="mt-3 text-[15px] text-[color:var(--r2-error)]">{error}</p> : null}

      <R2Section title="Add Agon to your agent" id="access-setup">
        <p className="mb-4 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">Run this once, then confirm in your browser.</p>
        <Snippets items={setupSnippets(MCP_URL)} label="Client" />
        <dl className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4">
          {LEVELS.map((l) => (
            <div key={l.level}>
              <dt className="text-[15px] font-semibold leading-[22px] text-ink">{l.label}</dt>
              <dd className={MUTED}>{l.detail}</dd>
            </div>
          ))}
        </dl>
      </R2Section>

      <details className="group mt-8 border-t border-[color:var(--r2-edge)]">
        <summary className="flex min-h-[72px] cursor-pointer list-none items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
          <span><span className="block text-[16px] font-semibold leading-[22px] text-ink">Access tokens</span><span className={`block ${MUTED}`}>For servers that cannot open a browser</span></span>
          <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-[color:var(--r2-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <div className="pb-4 pt-2"><TokenAccess /></div>
      </details>
      <div className="mt-10"><R2Button href="/docs/developers#mcp">Read about access <Arrow /></R2Button></div>
    </>
  );
}

/// Personal tokens: named, shown once, revocable.
function TokenAccess() {
  const { show, about } = useMoney();
  const [tokens, setTokens] = useState<TokenRow[] | null | "error">(null);
  const [name, setName] = useState("");
  const [level, setLevel] = useState<TokenRow["level"]>("listing");
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [perHire, setPerHire] = useState<string>(BUDGET_DEFAULTS.perHire);
  const [daily, setDaily] = useState<string>(BUDGET_DEFAULTS.daily);
  const [categories, setCategories] = useState<BudgetCategory[]>(BUDGET_CATEGORY_OPTIONS.map((c) => c.id));
  const [allowOutside, setAllowOutside] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => { void listTokens().then((r) => setTokens(r.tokens)).catch(() => setTokens("error")); }, []);
  useEffect(load, [load]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) { setError("Give the token a name, for example Claude Code on laptop."); return; }
          const budget = level === "budget" ? budgetRequest({ perHire, daily, categories, allowOutside }) : null;
          if (budget && !budget.ok) { setError(budget.message); return; }
          setBusy(true);
          setError(null);
          void createToken({ name: name.trim(), level, days, ...(budget ? { budget: budget.budget } : {}) })
            .then((out) => { setFresh(out.token); setName(""); load(); })
            .catch((err) => setError(err instanceof StageApiError && err.code === "too_many_tokens" ? "You have 10 active tokens. Revoke one first." : err instanceof StageApiError && err.code === "caps_too_high" ? "Those limits are above what a token may spend." : "The token could not be created. Try again."))
            .finally(() => setBusy(false));
        }}
      >
        <R2Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Claude Code on laptop" autoComplete="off" />
        <fieldset className="grid grid-cols-[minmax(0,1fr)] gap-1">
          <legend className="text-[15px] font-semibold text-ink">Access</legend>
          {ACCESS_LEVELS.map((l) => (
            <label key={l.level} className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
              <input type="radio" name="level" className={RADIO} checked={level === l.level} onChange={() => setLevel(l.level)} />
              <span><span className="block text-[15px] font-medium leading-[24px] text-ink">{l.label}</span><span className={`block ${MUTED}`}>{l.detail}</span></span>
            </label>
          ))}
        </fieldset>
        {level === "budget" ? (
          <fieldset className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <legend className="mb-2 text-[15px] font-semibold text-ink">Spending limits</legend>
            <div className="grid grid-cols-2 gap-3">
              <R2Field label="One hire, US dollars" hint={about(perHire) ?? undefined} inputMode="decimal" value={perHire} onChange={(e) => setPerHire(e.target.value)} maxLength={10} autoComplete="off" />
              <R2Field label="One day, US dollars" hint={about(daily) ?? undefined} inputMode="decimal" value={daily} onChange={(e) => setDaily(e.target.value)} maxLength={10} autoComplete="off" />
            </div>
            <div className="grid sm:grid-cols-2">
              {BUDGET_CATEGORY_OPTIONS.map((c) => (
                <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink">
                  <input type="checkbox" className={RADIO} checked={categories.includes(c.id)} onChange={(e) => setCategories(e.target.checked ? [...categories, c.id] : categories.filter((x) => x !== c.id))} />
                  {c.label}
                </label>
              ))}
            </div>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
              <input type="checkbox" className={RADIO} checked={allowOutside} onChange={(e) => setAllowOutside(e.target.checked)} />
              <span><span className="block text-[15px] font-medium leading-[24px] text-ink">Allow outside services</span><span className={`block ${MUTED}`}>Paid in real money. Agon cannot refund them.</span></span>
            </label>
            <p className={MUTED}>Your wallet limits still apply. Revoke the token here to stop it at once.</p>
          </fieldset>
        ) : null}
        <fieldset>
          <legend className="text-[15px] font-semibold text-ink">Expires after</legend>
          <div className="mt-1 flex flex-wrap gap-x-6">
            {EXPIRY_DAYS.map((d) => (
              <label key={d} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink"><input type="radio" name="days" className={RADIO} checked={days === d} onChange={() => setDays(d)} />{d} days</label>
            ))}
          </div>
        </fieldset>
        {error ? <p role="alert" className="text-[15px] leading-[22px] text-[color:var(--r2-error)]">{error}</p> : null}
        <R2Button type="submit" busy={busy}>{busy ? "Creating" : "Create token"}</R2Button>
      </form>

      {fresh ? (
        <div>
          <R2Notice tone="attention" title="Shown once" role="status">
            Store it in the AGON_TOKEN environment variable, never in a chat.
            <code className="mt-3 block break-all font-mono text-[13px] leading-[20px]">{fresh}</code>
            <span className="-ml-2 mt-1 block"><R2Copy text={fresh} label="Copy token" /></span>
          </R2Notice>
          <div className="mt-4"><Snippets items={tokenSnippets(MCP_URL)} label="Setup" /></div>
          <div className="mt-2"><R2Button variant="text" onClick={() => setFresh(null)}>Done</R2Button></div>
        </div>
      ) : null}

      <div>
        {tokens === null ? <p role="status" className={MUTED}>Loading your tokens.</p>
          : tokens === "error" ? <R2Notice tone="attention" title="Your tokens could not be loaded" role="alert">Active tokens still work. Try again in a moment.</R2Notice>
            : tokens.length === 0 ? <p className={MUTED}>No tokens yet.</p>
              : tokens.map((t) => (
                <R2Row key={t.id} icon={<AccountIcon name="layers" />} tone={t.active ? "ok" : "waiting"} title={t.name}
                  detail={[t.active ? "Active" : t.revokedAt ? "Revoked" : "Expired", ACCESS_LEVELS.find((l) => l.level === t.level)?.label, budgetLine(t, show), `Created ${day(t.createdAt)}`, `Expires ${day(t.expiresAt)}`, `Last used ${day(t.lastUsedAt)}`].filter(Boolean).join("  ·  ")}
                  trailing={t.active ? (
                    <R2Inline danger={confirming === t.id} onClick={() => {
                      if (confirming !== t.id) { setConfirming(t.id); return; }
                      setConfirming(null);
                      setError(null);
                      void revokeToken(t.id).then(load).catch(() => setError("The token could not be revoked. Try again."));
                    }}>{confirming === t.id ? "Revoke now?" : "Revoke"}</R2Inline>
                  ) : <span />} />
              ))}
      </div>
    </div>
  );
}
