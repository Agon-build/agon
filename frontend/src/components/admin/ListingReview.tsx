"use client";

import { useState } from "react";

import { TextField } from "@/components/agon/list/ListFields";
import { adminCall, adminTrouble, shortCode } from "@/lib/admin";
import { StaffAsk, StaffButton, StaffCard, StaffDone, StaffEmpty, StaffError, StaffFacts, StaffTag } from "./ui";

type Evidence = { id: string; passed: boolean; evidenceHash: string; evidence: { error?: string }; createdAt: string };
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/// Rechecks, approvals and the two wallets allowed to verify and score. Every action joins the
/// queue shown under Activity; the server refuses it when its own wallet lacks the right.
export function ListingReview({ token }: { token: string }) {
  const [listingId, setListingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<{ id: string; runs: Evidence[] } | null>(null);
  const id = /^[1-9]\d*$/.test(listingId.trim()) ? Number(listingId) : 0;

  async function queue(kind: string, targetId: number, params: Record<string, unknown>) {
    setBusy(true); setError(null); setDone(null);
    try {
      const { id: queued } = await adminCall<{ id?: string }>(token, "/admin/commands", { kind, targetId, params });
      setDone(`Sent${queued ? ` as number ${queued}` : ""}. Follow it under Activity.`);
    } catch (cause) { setError(adminTrouble(cause, "The server did not answer. Check Activity before you try again.")); }
    finally { setBusy(false); }
  }
  async function loadEvidence() {
    setBusy(true); setError(null); setDone(null);
    try { setEvidence({ id: String(id), runs: (await adminCall<{ evidence?: Evidence[] }>(token, `/admin/agon/evidence/${id}`)).evidence ?? [] }); }
    catch (cause) { setError(adminTrouble(cause, "Test results did not load. Try again.")); }
    finally { setBusy(false); }
  }

  return (
    <>
      {error ? <StaffError>{error}</StaffError> : null}
      {done ? <StaffDone>{done}</StaffDone> : null}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-3">
        <StaffCard title="Review a listing" note="Read its test results before you verify it." level={3}>
          <TextField label="Listing number" inputMode="numeric" value={listingId} onChange={(e) => { setListingId(e.target.value); setEvidence(null); }} />
          <div className="flex flex-wrap gap-2">
            <StaffButton disabled={busy || !id} onClick={() => void loadEvidence()}>Test results</StaffButton>
            <StaffButton disabled={busy || !id} onClick={() => void queue("agon_recheck_listing", id, { listingId })}>Recheck</StaffButton>
            <StaffAsk label="Verify" variant="primary" disabled={busy || !id} question={`Mark listing ${id} as Verified on the public record?`} yes="Yes, verify" onYes={() => void queue("agon_verify_listing", id, { listingId })} />
          </div>
          {evidence ? evidence.runs.length === 0 ? <StaffEmpty>No test results for listing {evidence.id}.</StaffEmpty> : evidence.runs.map((run) => (
            <div key={run.id} className="border-t border-[color:var(--r2-edge)] pt-3">
              <p className="flex items-center justify-between gap-3 text-[15px]"><time dateTime={run.createdAt}>{new Date(run.createdAt).toLocaleString()}</time><StaffTag tone={run.passed ? "ok" : "error"}>{run.passed ? "Passed" : "Failed"}</StaffTag></p>
              {run.evidence?.error ? <p className="mt-1 text-[15px] text-[color:var(--r2-error)] [overflow-wrap:anywhere]">{run.evidence.error}</p> : null}
              <StaffFacts rows={[["Result code", shortCode(run.evidenceHash), run.evidenceHash]]} />
            </div>
          )) : null}
        </StaffCard>
        <RoleCard title="Verifier wallet" note="This wallet may mark listings as Verified." role="verify listings" busy={busy} onSet={(on, wallet) => void queue(on ? "agon_grant_verifier" : "agon_revoke_verifier", 0, { verifier: wallet })} />
        <RoleCard title="Arena scorer wallet" note="This wallet may start and score Arena tests." role="score Arena tests" busy={busy} onSet={(on, wallet) => void queue(on ? "agon_grant_arena_evaluator" : "agon_revoke_arena_evaluator", 0, { evaluator: wallet })} />
      </div>
    </>
  );
}

function RoleCard({ title, note, role, busy, onSet }: { title: string; note: string; role: string; busy: boolean; onSet: (on: boolean, wallet: string) => void }) {
  const [value, setValue] = useState("");
  const wallet = value.trim();
  const ok = ADDRESS.test(wallet);
  return (
    <StaffCard title={title} note={note} level={3}>
      <TextField label="Wallet address" autoComplete="off" spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)} error={wallet && !ok ? "Use the full 0x address." : undefined} />
      <div className="flex flex-wrap gap-2">
        <StaffAsk label="Allow" variant="primary" disabled={busy || !ok} question={`Let ${wallet} ${role}?`} yes="Yes, allow" onYes={() => onSet(true, wallet)} />
        <StaffAsk label="Remove" variant="danger" disabled={busy || !ok} question={`Stop ${wallet} from being able to ${role}?`} yes="Yes, remove" onYes={() => onSet(false, wallet)} />
      </div>
    </StaffCard>
  );
}
