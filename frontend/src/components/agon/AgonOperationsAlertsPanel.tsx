"use client";

import { useCallback, useEffect, useState } from "react";

import { R2Inline, type Tone } from "@/components/r2/ui";
import { StaffButton, StaffCard, StaffDetails, StaffEmpty, StaffError, StaffTag } from "@/components/admin/ui";
import { adminCall, adminTrouble } from "@/lib/admin";

type OperationsAlert = {
  alertId: string;
  source: "certification" | "arena" | "stage";
  severity: "info" | "warning" | "critical";
  status: "open" | "acknowledged" | "resolved";
  title: string;
  body: string | null;
  href: string | null;
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  acknowledgedAt: string | null;
};

const SEVERITY: Record<OperationsAlert["severity"], [string, Tone]> = { critical: ["Urgent", "error"], warning: ["Warning", "attention"], info: ["Note", "waiting"] };
const SOURCE: Record<OperationsAlert["source"], string> = { certification: "Agent checks", arena: "Arena", stage: "Hiring" };
const STATUS: Record<OperationsAlert["status"], string> = { open: "open", acknowledged: "seen", resolved: "solved" };

export function AgonOperationsAlertsPanel({ adminToken }: { adminToken: string }) {
  const [alerts, setAlerts] = useState<OperationsAlert[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true); setError(null);
    try { setAlerts((await adminCall<{ alerts?: OperationsAlert[] }>(adminToken, "/admin/agon/alerts?limit=100")).alerts ?? []); }
    catch (cause) { setError(adminTrouble(cause, "Alerts did not load. Try again.")); }
    finally { setBusy(false); }
  }, [adminToken]);
  useEffect(() => { void load(); }, [load]);

  async function acknowledge(alertId: string) {
    setBusy(true); setError(null);
    try { await adminCall(adminToken, `/admin/agon/alerts/${encodeURIComponent(alertId)}/acknowledge`, undefined, "POST"); await load(); }
    catch (cause) { setError(adminTrouble(cause, "That was not saved. Try again.")); setBusy(false); }
  }

  const open = (alerts ?? []).filter((alert) => alert.status === "open");
  const history = (alerts ?? []).filter((alert) => alert.status !== "open").slice(0, 20);
  return (
    <StaffCard title="Needs attention" note="Also sent to the team on Telegram." action={<R2Inline disabled={busy} onClick={() => void load()}>{busy ? "Loading" : "Refresh"}</R2Inline>}>
      {error ? <StaffError>{error}</StaffError> : null}
      {!alerts ? (error ? null : <StaffEmpty>Loading alerts</StaffEmpty>) : open.length === 0 ? <StaffEmpty>Nothing needs attention.</StaffEmpty> : <AlertList alerts={open} busy={busy} onSeen={(id) => void acknowledge(id)} />}
      {history.length > 0 ? <StaffDetails plain title="Seen and solved"><AlertList alerts={history} busy={busy} /></StaffDetails> : null}
    </StaffCard>
  );
}

function AlertList({ alerts, busy, onSeen }: { alerts: OperationsAlert[]; busy: boolean; onSeen?: (alertId: string) => void }) {
  return (
    <ul className="divide-y divide-[color:var(--r2-edge)]">
      {alerts.map((alert) => {
        const [label, tone] = SEVERITY[alert.severity];
        return (
          <li key={alert.alertId} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0">
            <div className="min-w-0 flex-1 basis-[260px]">
              <p className="flex flex-wrap items-center gap-2 text-[13px] text-[color:var(--r2-muted)]"><StaffTag tone={tone}>{label}</StaffTag>{SOURCE[alert.source] ?? alert.source}, {STATUS[alert.status] ?? alert.status}{alert.occurrenceCount > 1 ? `, seen ${alert.occurrenceCount} times` : ""}</p>
              <p className="mt-2 text-[16px] font-semibold leading-[22px] [overflow-wrap:anywhere]">{alert.title}</p>
              {alert.body ? <p className="mt-1 text-[15px] leading-[22px] [overflow-wrap:anywhere]">{alert.body}</p> : null}
              <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Last seen {new Date(alert.lastSeenAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</p>
            </div>
            <div className="flex items-center gap-2">
              {alert.href ? <R2Inline href={alert.href}>Open</R2Inline> : null}
              {onSeen && alert.severity === "critical" ? <StaffButton disabled={busy} onClick={() => onSeen(alert.alertId)}>Mark as seen</StaffButton> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
