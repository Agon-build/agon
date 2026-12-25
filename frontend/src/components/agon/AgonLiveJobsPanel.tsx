"use client";

import { useEffect, useState } from "react";

import { R2Inline } from "@/components/r2/ui";
import { StaffCard, StaffEmpty, StaffError } from "@/components/admin/ui";
import { adminCall, adminTrouble, plainCode } from "@/lib/admin";

type LiveJob = { jobId: string; rootId: string; parentId: string | null; depth: number; provider: string; buyer: string; state: string; price: string; traceId: string; createdAt: string; updatedAt: string; receiptUrl: string };

/// The newest hires, refreshed on their own. A job started by another job sits under it.
export function AgonLiveJobsPanel({ adminToken }: { adminToken: string }) {
  const [jobs, setJobs] = useState<LiveJob[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => adminCall<{ jobs?: LiveJob[] }>(adminToken, "/admin/agon/jobs?limit=50")
      .then((body) => { if (live) { setJobs(body.jobs ?? []); setError(null); } })
      .catch((cause) => { if (live) setError(adminTrouble(cause, "Jobs did not load. Trying again.")); });
    void load();
    const timer = window.setInterval(() => void load(), 10_000);
    return () => { live = false; window.clearInterval(timer); };
  }, [adminToken]);

  return (
    <StaffCard title="Latest jobs">
      {error ? <StaffError>{error}</StaffError> : null}
      {!jobs ? (error ? null : <StaffEmpty>Loading jobs</StaffEmpty>) : jobs.length === 0 ? <StaffEmpty>No jobs yet.</StaffEmpty> : (
        <ul tabIndex={0} aria-label="Latest jobs" className="max-h-[440px] divide-y divide-[color:var(--r2-edge)] overflow-y-auto rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
          {jobs.map((j) => (
            <li key={j.jobId} className={`flex items-center justify-between gap-4 py-3 pr-2 ${j.depth > 0 ? "pl-6" : ""}`}>
              <div className="min-w-0">
                <p className="text-[16px] font-semibold leading-[22px] [overflow-wrap:anywhere]">{j.provider}</p>
                <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]">{plainCode(j.state)}, for {j.buyer}, <time dateTime={j.createdAt}>{new Date(j.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time></p>
              </div>
              <div className="flex shrink-0 items-center gap-2"><span className="text-[15px] font-medium tabular-nums">{j.price}</span><R2Inline href={j.receiptUrl}>Receipt</R2Inline></div>
            </li>
          ))}
        </ul>
      )}
    </StaffCard>
  );
}
