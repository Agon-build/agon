"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { TextField } from "@/components/agon/list/ListFields";
import { R2Button, R2Page } from "@/components/r2/ui";
import { StaffError } from "@/components/admin/ui";
import { sentence } from "@/lib/agon/sign-in-copy";
import { changeStaffPassword, staffLogin } from "@/lib/support";

export function SupportStaffLogin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mustChange, setMustChange] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");

  async function login(form: FormData) {
    setBusy(true); setError("");
    try {
      const password = String(form.get("password") ?? "");
      const result = await staffLogin(String(form.get("email") ?? ""), password);
      if (result.staff.mustChangePassword) { setCurrentPassword(password); setMustChange(true); }
      else router.replace("/support/admin");
    } catch (cause) { setError(cause instanceof Error ? sentence(cause.message) : "Sign in failed."); }
    finally { setBusy(false); }
  }

  async function change(form: FormData) {
    const next = String(form.get("newPassword") ?? "");
    if (next !== String(form.get("confirmPassword") ?? "")) { setError("The two passwords do not match."); return; }
    setBusy(true); setError("");
    try { await changeStaffPassword(currentPassword, next); router.replace("/support/admin"); }
    catch (cause) { setError(cause instanceof Error ? sentence(cause.message) : "The password did not change. Try again."); }
    finally { setBusy(false); }
  }

  // Submitted by hand, not as a form action, so a refused sign-in keeps what was typed.
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); if (!busy) void (mustChange ? change : login)(new FormData(e.currentTarget)); };

  return (
    <R2Page title={mustChange ? "Choose your password" : "Support team sign in"} subtitle={mustChange ? "Replace the temporary password first." : "Use the account the Agon owner made for you."}>
      <form key={mustChange ? "change" : "login"} onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {mustChange ? <>
          <TextField label="New password" name="newPassword" type="password" required minLength={12} maxLength={128} autoComplete="new-password" hint="At least 12 characters." />
          <TextField label="New password again" name="confirmPassword" type="password" required minLength={12} maxLength={128} autoComplete="new-password" />
        </> : <>
          <TextField label="Work email" name="email" type="email" required autoComplete="username" />
          <TextField label="Password" name="password" type="password" required autoComplete="current-password" />
        </>}
        {error ? <StaffError>{error}</StaffError> : null}
        <R2Button type="submit" busy={busy}>{busy ? "Checking" : mustChange ? "Save password" : "Sign in"}</R2Button>
      </form>
    </R2Page>
  );
}
