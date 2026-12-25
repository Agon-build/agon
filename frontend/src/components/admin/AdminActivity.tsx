"use client";

import { useEffect, useState } from "react";

import type { Tone } from "@/components/r2/ui";
import { adminCall, adminTrouble, plainCode } from "@/lib/admin";
import { StaffCard, StaffEmpty, StaffError, StaffTag } from "./ui";

interface AdminCommand { id: string; kind: string; targetId: string; status: string; result: string | null }

const STATUS: Record<string, [string, Tone]> = { done: ["Done", "ok"], error: ["Failed", "error"], running: ["Running", "attention"], pending: ["Waiting", "waiting"] };

/// What the console has asked the server to do, refreshed on its own.
export function AdminActivity({ token }: { token: string }) {
  const [rows, setRows] = useState<AdminCommand[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => adminCall<{ commands?: AdminCommand[] }>(token, "/admin/commands")
      .then((data) => { if (live) { setRows(data.commands ?? []); setError(null); } })
      .catch((cause) => { if (live) setError(adminTrouble(cause, "Activity did not load. Trying again.")); });
    void load();
    const timer = window.setInterval(() => void load(), 4000);
    return () => { live = false; window.clearInterval(timer); };
  }, [token]);

  return (
    <StaffCard title="Activity" note="Actions sent from this console.">
      {error ? <StaffError>{error}</StaffError> : null}
      {!rows ? (error ? null : <StaffEmpty>Loading activity</StaffEmpty>) : rows.length === 0 ? <StaffEmpty>Nothing yet.</StaffEmpty> : (
        <ul className="divide-y divide-[color:var(--r2-edge)]">
          {rows.map((r) => {
            const [label, tone] = STATUS[r.status] ?? [plainCode(r.status), "waiting" as Tone];
            return (
              <li key={r.id} className="py-3">
                <div className="flex items-center justify-between gap-4">
                  <span className="min-w-0 text-[16px] font-semibold leading-[22px] [overflow-wrap:anywhere]">{plainCode(r.kind)}{r.targetId && r.targetId !== "0" ? ` ${r.targetId}` : ""}</span>
                  <StaffTag tone={tone}>{label}</StaffTag>
                </div>
                {r.result ? <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]">{r.result}</p> : null}
              </li>
            );
          })}
        </ul>
      )}
    </StaffCard>
  );
}
