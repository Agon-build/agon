"use client";

import { useState, type FormEvent } from "react";

import { SelectField, TextField } from "@/components/agon/list/ListFields";
import { R2Button, R2Page, R2Section } from "@/components/r2/ui";
import { StaffButton, StaffDone, StaffEmpty, StaffError, StaffTag } from "@/components/admin/ui";
import { sentence } from "@/lib/agon/sign-in-copy";
import { createStaffAccount, disableStaffAccount, listStaffAccounts, type StaffAccountRecord } from "@/lib/support";
import { STAFF_ROLES, staffRole } from "@/lib/support-staff";

export function SupportStaffSetup() {
  const [token, setToken] = useState("");
  const [staff, setStaff] = useState<StaffAccountRecord[]>([]);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [closing, setClosing] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>, fallback: string, success = ""): Promise<boolean> {
    setBusy(true); setError(""); setDone("");
    try {
      await action();
      setStaff((await listStaffAccounts(token)).staff);
      setUnlocked(true); setDone(success);
      return true;
    } catch (cause) { setError(cause instanceof Error ? sentence(cause.message) : fallback); return false; }
    finally { setBusy(false); }
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const box = e.currentTarget;
    const form = new FormData(box);
    const value = (key: string) => String(form.get(key) ?? "");
    const ok = await run(() => createStaffAccount(token, { email: value("email"), displayName: value("displayName"), password: value("password"), role: value("role") || "support" }), "The account was not made. Try again.", `Account made for ${value("displayName")}.`);
    if (ok) box.reset();
  }

  if (!unlocked) return (
    <R2Page title="Support team setup" subtitle="Add or close support accounts.">
      <form onSubmit={(e) => { e.preventDefault(); if (token && !busy) void run(async () => {}, "Access failed."); }} className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <TextField label="Owner access key" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} hint="Never saved in this browser." />
        {error ? <StaffError>{error}</StaffError> : null}
        <R2Button type="submit" busy={busy} disabled={!token}>{busy ? "Checking" : "Open team setup"}</R2Button>
      </form>
    </R2Page>
  );

  return (
    <R2Page title="Support team setup" subtitle="Add or close support accounts.">
      {error ? <StaffError>{error}</StaffError> : null}
      {done ? <StaffDone>{done}</StaffDone> : null}
      <R2Section title="Team" id="team-list">
        {staff.length === 0 ? <StaffEmpty>No accounts yet.</StaffEmpty> : (
          <ul className="divide-y divide-[color:var(--r2-edge)]">
            {staff.map((person) => (
              <li key={person.staff_id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[16px] font-semibold leading-[22px] text-ink [overflow-wrap:anywhere]">{person.display_name}</p>
                    <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]">{person.email}, {staffRole(person.role)}</p>
                  </div>
                  {person.status !== "active" ? <StaffTag>Closed</StaffTag> : closing === person.staff_id ? null : <StaffButton variant="danger" disabled={busy} onClick={() => setClosing(person.staff_id)}>Close<span className="sr-only"> account of {person.display_name}</span></StaffButton>}
                </div>
                {closing === person.staff_id && person.status === "active" ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <p className="mr-auto text-[15px] leading-[22px] text-ink">Close this account?</p>
                    <StaffButton disabled={busy} onClick={() => setClosing(null)}>Keep it</StaffButton>
                    <StaffButton variant="danger" disabled={busy} onClick={() => void run(() => disableStaffAccount(token, person.staff_id), "The account is still open. Try again.", `${person.display_name}'s account is closed.`).then((ok) => { if (ok) setClosing(null); })}>Yes, close it</StaffButton>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </R2Section>
      <R2Section title="Add a teammate" id="team-add">
        <form onSubmit={(e) => void create(e)} className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">
          <TextField label="Name" name="displayName" required minLength={2} maxLength={80} autoComplete="off" />
          <TextField label="Work email" name="email" type="email" required autoComplete="off" />
          <TextField label="Temporary password" name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" hint="Share it privately. They change it at first sign-in." />
          <SelectField label="Role" name="role">{STAFF_ROLES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</SelectField>
          <R2Button type="submit" busy={busy}>{busy ? "Saving" : "Make account"}</R2Button>
        </form>
      </R2Section>
    </R2Page>
  );
}
