"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";

import { AdminActivity } from "@/components/admin/AdminActivity";
import { AdminOverview, type Overview } from "@/components/admin/AdminOverview";
import { AdminPeople } from "@/components/admin/AdminPeople";
import { ListingReview } from "@/components/admin/ListingReview";
import { StaffDetails, StaffError, StaffHeader, StaffTag } from "@/components/admin/ui";
import { AgonAdminConsole } from "@/components/agon/AgonAdminConsole";
import { TextField } from "@/components/agon/list/ListFields";
import { R2Button, R2Inline, R2Page } from "@/components/r2/ui";
import { AdminDenied, adminCall, adminTrouble } from "@/lib/admin";
import { IS_AGON_DEPLOYMENT } from "@/lib/product";
import type { ArcRunTabId } from "./ArcRunTabs";

const ArcRunTabs = dynamic(() => import("./ArcRunTabs").then((m) => m.ArcRunTabs));

/// Internal console. Not linked from the product and gated entirely by the admin key, sent as the
/// x-admin-token header on every call. The key is held in memory only, so it is per tab, is never
/// written to disk, and a refresh asks for it again.

/// `admin` tabs carry write actions and are hidden from a support-tier key.
type TabId = "overview" | "people" | "agents" | "activity" | ArcRunTabId;
/// ArcRun contest and treasury tools stay with the ArcRun deployment.
const ARCRUN_TABS: ReadonlySet<TabId> = new Set<TabId>(["missions", "events", "treasury", "settlements"]);
const TABS: Array<{ id: TabId; label: string; admin?: boolean }> = [
  { id: "overview", label: "Overview" },
  { id: "people", label: "People" },
  { id: "settlements", label: "Settlements" },
  { id: "missions", label: "Missions", admin: true },
  { id: "events", label: "Events", admin: true },
  { id: "treasury", label: "Treasury", admin: true },
  { id: "agents", label: "Agents", admin: true },
  { id: "activity", label: "Activity" },
];

export default function AdminPage() {
  const [token, setToken] = useState<string | null>(null);
  const [draftToken, setDraftToken] = useState("");
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [level, setLevel] = useState<"admin" | "support">("admin");
  const [tab, setTab] = useState<TabId>("overview");

  const load = useCallback(async (key: string) => {
    setLoading(true); setError(null);
    try {
      const next = await adminCall<Overview>(key, "/admin/overview");
      // The tier hides money actions from a support key. An older server without this call means full admin.
      const who = await adminCall<{ level?: string }>(key, "/admin/whoami").catch(() => null);
      setLevel(who?.level === "support" ? "support" : "admin");
      setData(next); setToken(key); setDraftToken("");
    } catch (cause) {
      setError(adminTrouble(cause, "The server did not answer. Try again."));
      // A key that is refused locks the console; a passing fault keeps what is on screen.
      if (cause instanceof AdminDenied) { setToken(null); setData(null); }
    } finally { setLoading(false); }
  }, []);

  function lock() { setToken(null); setData(null); setDraftToken(""); setError(null); setTab("overview"); }

  if (!token || !data) return (
    <div className="min-h-screen bg-canvas text-ink">
      <StaffHeader title="Admin" />
      <main>
        <R2Page title="Admin console" subtitle="Enter the admin key to open it.">
          <form onSubmit={(e) => { e.preventDefault(); const key = draftToken.trim(); if (key && !loading) void load(key); }} className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <TextField label="Admin key" type="password" autoComplete="off" value={draftToken} onChange={(e) => setDraftToken(e.target.value)} hint="Kept in this tab only. A refresh asks again." />
            {error ? <StaffError>{error}</StaffError> : null}
            <R2Button type="submit" busy={loading} disabled={!draftToken.trim()}>{loading ? "Checking" : "Open"}</R2Button>
          </form>
        </R2Page>
      </main>
    </div>
  );

  const visibleTabs = TABS.filter((t) => (level === "admin" || !t.admin) && (!IS_AGON_DEPLOYMENT || !ARCRUN_TABS.has(t.id)));
  const active: TabId = visibleTabs.some((t) => t.id === tab) ? tab : "overview";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <StaffHeader title="Admin">
        <R2Inline disabled={loading} onClick={() => void load(token)}>{loading ? "Loading" : "Refresh"}</R2Inline>
        <R2Inline onClick={lock}>Lock</R2Inline>
      </StaffHeader>
      <main className="mx-auto w-full max-w-[1280px] px-[22px] pb-16 pt-6 md:px-10">
        <div className="flex flex-wrap items-center gap-3"><h1 className="text-[32px] font-bold leading-[36px] tracking-[-0.01em]">Admin console</h1>{level === "support" ? <StaffTag tone="attention">Support key</StaffTag> : null}</div>
        <nav aria-label="Console" className="mt-4 flex flex-wrap gap-2">
          {visibleTabs.map((t) => (
            <button key={t.id} type="button" aria-current={active === t.id ? "page" : undefined} onClick={() => setTab(t.id)} className={`min-h-11 rounded-[12px] px-4 text-[15px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] ${active === t.id ? "bg-[color:var(--r2-accent-surface)] text-[color:var(--r2-action)]" : "text-ink hover:bg-[color:var(--r2-soft)]"}`}>{t.label}</button>
          ))}
        </nav>
        {error ? <div className="mt-4"><StaffError>{error}</StaffError></div> : null}
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6">
          {active === "overview" ? <AdminOverview data={data} /> : null}
          {active === "people" ? <AdminPeople token={token} /> : null}
          {active === "agents" ? <><AgonAdminConsole adminToken={token} /><StaffDetails title="Listing review and permissions"><ListingReview token={token} /></StaffDetails></> : null}
          {active === "activity" ? <AdminActivity token={token} /> : null}
          {ARCRUN_TABS.has(active) ? <ArcRunTabs tab={active as ArcRunTabId} token={token} data={data} reload={() => void load(token)} /> : null}
        </div>
      </main>
    </div>
  );
}
