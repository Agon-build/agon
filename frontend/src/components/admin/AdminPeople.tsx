"use client";

import { useCallback, useEffect, useState } from "react";

import { TextField } from "@/components/agon/list/ListFields";
import { adminCall, adminTrouble, shortCode } from "@/lib/admin";
import { IS_AGON_DEPLOYMENT } from "@/lib/product";
import { StaffCard, StaffEmpty, StaffError, StaffStats, StaffTag } from "./ui";

interface Person {
  address: string;
  isPlatform: boolean;
  hasIdentity: boolean;
  entered: boolean;
  agents: number;
  identity: { email: string | null; x: string | null; discord: string | null; telegram: string | null; circleWallet: boolean; passkey: boolean };
  createdAt: string;
}
interface PeopleData {
  summary: { total: number; realOperators: number; clearlyHuman: number; enteredEvent: number; clearlyHumanWhoEntered: number; humanFundedCampaigns: number; humanFundedPoolUsdc: string };
  operators: Person[];
}

/// Every account, refreshed on its own so a new sign-up appears without a reload.
export function AdminPeople({ token }: { token: string }) {
  const [data, setData] = useState<PeopleData | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setData(await adminCall<PeopleData>(token, "/admin/operators")); setError(null); }
    catch (cause) { setError(adminTrouble(cause, "Accounts did not load. Trying again.")); }
  }, [token]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 6000);
    return () => window.clearInterval(timer);
  }, [load]);

  const s = data?.summary;
  const find = q.trim().toLowerCase();
  const rows = (data?.operators ?? []).filter((o) => !find || [o.address, o.identity.email, o.identity.x, o.identity.discord, o.identity.telegram].some((v) => v?.toLowerCase().includes(find)));

  return (
    <>
      {s ? <StaffStats items={[
        { label: "Accounts", value: s.realOperators },
        { label: "With a way to reach them", value: s.clearlyHuman },
        // Events and campaigns are ArcRun's records.
        ...(IS_AGON_DEPLOYMENT ? [] : [
          { label: "Entered an event", value: s.enteredEvent },
          { label: "Reachable and entered", value: s.clearlyHumanWhoEntered },
          { label: "Funded campaigns", value: s.humanFundedCampaigns },
          { label: "Campaign pool", value: s.humanFundedPoolUsdc },
        ]),
      ]} /> : null}
      <StaffCard title="Accounts" note={s && s.total !== s.realOperators ? "Agon's own wallets are listed but not counted above." : undefined}>
        <TextField label="Find an account" type="search" value={q} onChange={(e) => setQ(e.target.value)} hint="Email, handle or address." />
        {error ? <StaffError>{error}</StaffError> : null}
        {!data ? (error ? null : <StaffEmpty>Loading accounts</StaffEmpty>) : rows.length === 0 ? <StaffEmpty>{find ? "No account matches." : "No accounts yet."}</StaffEmpty> : (
          <ul tabIndex={0} aria-label="Accounts" className="max-h-[560px] divide-y divide-[color:var(--r2-edge)] overflow-y-auto rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
            {rows.map((o) => {
              const ways = [o.identity.email && "Email", o.identity.x && "X", o.identity.discord && "Discord", o.identity.telegram && "Telegram", o.identity.passkey && "Passkey", o.identity.circleWallet && "Agon wallet"].filter(Boolean).join(", ");
              return (
                <li key={o.address} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 pr-2">
                  <div className="min-w-0">
                    <a href={`/operators/${o.address}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-[12px] text-[16px] font-semibold text-ink [overflow-wrap:anywhere] hover:text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">{shortCode(o.address)}<span className="sr-only">, opens their page</span></a>
                    <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{ways || (o.isPlatform ? "Runs the service" : "Wallet only")}</p>
                  </div>
                  <div className="flex items-center gap-3 text-[13px] text-[color:var(--r2-muted)]">
                    {o.isPlatform ? <StaffTag>Agon</StaffTag> : null}
                    {!IS_AGON_DEPLOYMENT ? <span>{o.agents} {o.agents === 1 ? "agent" : "agents"}{o.entered ? ", entered" : ""}</span> : null}
                    <time dateTime={o.createdAt}>{new Date(o.createdAt).toLocaleDateString()}</time>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </StaffCard>
    </>
  );
}
