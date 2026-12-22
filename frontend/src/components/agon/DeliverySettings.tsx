"use client";
import { useCallback, useEffect, useState } from "react";

import { addDeliveryEmail, connectTelegram, disconnectTelegram, getDeliveries, removeDeliveryEmail, StageApiError, verifyDeliveryEmail, type DeliverySettings as Settings } from "@/lib/agon/stage";
import { emailAddError, telegramStart } from "@/lib/agon/delivery-view";
import { AccountIcon } from "@/components/r2/AccountIcons";
import { Arrow, R2Button, R2Copy, R2Field, R2Inline, R2Notice, R2Row } from "@/components/r2/ui";

/// Account, Delivery preferences (frame delivery 41:3693): where finished jobs and watch
/// alerts are sent, adding an email, and connecting Telegram.
export function DeliverySettings() {
  const [s, setS] = useState<Settings | null | "error">(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [link, setLink] = useState<{ url: string; command: string; bot: string } | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [another, setAnother] = useState(false);
  const [emailNote, setEmailNote] = useState<string | null>(null);

  const load = useCallback(() => {
    getDeliveries().then(setS).catch(() => setS("error"));
  }, []);
  useEffect(() => { load(); }, [load]);

  // While a link is open, check every few seconds so "Connected" shows without a reload.
  const connected = s !== null && s !== "error" && s.telegram.connected;
  useEffect(() => {
    if (!link || connected) return;
    const timer = window.setInterval(load, 3_000);
    return () => window.clearInterval(timer);
  }, [link, connected, load]);
  useEffect(() => { if (connected) setLink(null); }, [connected]);

  async function connect() {
    setBusy(true); setNote(null);
    // Open the tab during the click, so the browser does not block it as a popup, then point it at Telegram.
    const tab = window.open("about:blank", "_blank");
    // The new tab must not be able to reach back into this page.
    if (tab) tab.opener = null;
    try {
      const { url } = await connectTelegram();
      if (tab) tab.location.href = url;
      setLink(telegramStart(url));
    } catch {
      tab?.close();
      setNote("Agon could not make a Telegram link. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  const reason = (e: unknown) => (e instanceof StageApiError ? e.code : "network_unavailable");
  async function sendCode() {
    setBusy(true); setEmailNote(null);
    try { await addDeliveryEmail(emailInput.trim()); setAnother(false); setCodeInput(""); load(); } catch (e) { setEmailNote(emailAddError(reason(e))); } finally { setBusy(false); }
  }
  async function confirmCode() {
    setBusy(true); setEmailNote(null);
    try { await verifyDeliveryEmail(codeInput.trim()); setEmailInput(""); setCodeInput(""); load(); } catch (e) { setEmailNote(emailAddError(reason(e))); } finally { setBusy(false); }
  }
  async function removeEmail() {
    setBusy(true); setEmailNote(null);
    try { await removeDeliveryEmail(); load(); } catch (e) { setEmailNote(emailAddError(reason(e))); } finally { setBusy(false); }
  }

  async function disconnect() {
    setBusy(true); setNote(null);
    try { await disconnectTelegram(); load(); } catch { setNote("Agon could not disconnect Telegram. Try again."); } finally { setBusy(false); }
  }

  if (s === null) return <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading where your results go.</p>;
  if (s === "error") return <R2Notice tone="attention" title="Your delivery settings could not be loaded" role="alert">Your results still show in the bell and in My work.</R2Notice>;

  const telegramText = !s.telegram.available ? "Not available right now" : s.telegram.connected ? "Connected" : link ? "Waiting for you to tap Start" : "Not connected";
  const adding = !s.email.address && s.email.canAdd;
  return (
    <>
      {s.email.on ? (
        <R2Notice tone="ok" title="Email is on">Updates go to <span className="break-all">{s.email.address}</span>. You can always find your results in My work.</R2Notice>
      ) : (
        <R2Notice tone="waiting" title={s.email.address ? "Email is coming soon" : "Email is off"}>Every result still shows in the bell and in My work.</R2Notice>
      )}
      {s.email.source === "added" ? <div className="mt-1"><R2Inline disabled={busy} onClick={() => void removeEmail()}>Remove this email</R2Inline></div> : null}
      {adding && s.email.pending && !another ? (
        <form className="mt-6 grid gap-3" onSubmit={(e) => { e.preventDefault(); void confirmCode(); }}>
          <R2Field label="6-digit code" hint={`Sent to ${s.email.pending}`} value={codeInput} onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" />
          <R2Button type="submit" busy={busy} disabled={codeInput.length !== 6}>Confirm email</R2Button>
          {emailInput.includes("@") ? <R2Button variant="text" disabled={busy} onClick={() => void sendCode()}>Send a new code</R2Button> : null}
          <R2Button variant="text" disabled={busy} onClick={() => { setAnother(true); setEmailNote(null); }}>Use another email</R2Button>
        </form>
      ) : adding ? (
        <form className="mt-6 grid gap-3" onSubmit={(e) => { e.preventDefault(); void sendCode(); }}>
          <R2Field label="Email" type="email" value={emailInput} onChange={(e) => setEmailInput(e.target.value)} autoComplete="email" />
          <R2Button type="submit" busy={busy} disabled={!emailInput.includes("@")}>Send code</R2Button>
        </form>
      ) : null}
      {emailNote ? <p role="alert" className="mt-3 text-[15px] leading-[22px] text-[color:var(--r2-error)]">{emailNote}</p> : null}

      <div className="mt-6">
        <R2Row icon={<AccountIcon name="layers" />} tone={s.telegram.connected ? "ok" : "waiting"} title="Telegram" detail={telegramText}
          trailing={!s.telegram.available ? undefined
            : s.telegram.connected ? <R2Inline disabled={busy} onClick={() => void disconnect()}>Disconnect</R2Inline>
              : !link ? <R2Inline disabled={busy} onClick={() => void connect()}>Connect</R2Inline> : undefined} />
        {!s.telegram.connected && !link && s.telegram.available ? <p className="mt-2 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Opens Telegram. Tap Start there within 15 minutes.</p> : null}
        {link ? (
          <div className="mt-4 rounded-[20px] bg-[color:var(--r2-soft)] p-5 text-[15px] leading-[22px] text-ink">
            <p>Telegram opened in a new tab. Tap Start there.</p>
            <a href={link.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-[color:var(--r2-action)] underline underline-offset-4">Open it again</a>
            <p className="mt-2">No Start button? Send @{link.bot} this message:</p>
            <code className="mt-2 block break-all font-mono text-[13px]">{link.command}</code>
            <div className="-ml-2 mt-1"><R2Copy text={link.command} label="Copy message" /></div>
            <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">The link works once, for 15 minutes.</p>
          </div>
        ) : null}
        {note ? <p role="alert" className="mt-3 text-[15px] leading-[22px] text-[color:var(--r2-error)]">{note}</p> : null}
      </div>
      <div className="mt-10">{adding ? <R2Button variant="text" href="/work">My work</R2Button> : <R2Button href="/work">My work <Arrow /></R2Button>}</div>
    </>
  );
}
