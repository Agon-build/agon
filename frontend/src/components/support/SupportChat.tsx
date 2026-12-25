"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";

import { AreaField, TextField } from "@/components/agon/list/ListFields";
import { Arrow, R2Button, R2Notice, R2Page } from "@/components/r2/ui";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useAuth } from "@/hooks/useAuth";
import { loginHref } from "@/lib/agon/network";
import { authorLabel, cleanReference, formProblems, MESSAGE_LIMIT, openAccess, statusView, supportLink, supportTrouble, withReference, type SupportAccess, type SupportForm, type SupportTrouble } from "@/lib/agon/support-r2";
import { createSupportTicket, readSupportTicket, sendSupportMessage, type SupportMessage, type SupportTicket } from "@/lib/support";

const STORAGE_KEY = "agon-support-ticket-v1";
const TITLE_ID = "support-title";

// Storage can be blocked by the browser; the conversation still opens, it is just not kept.
function readSaved(): SupportAccess | null {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as SupportAccess | null; } catch { return null; }
}
function save(access: SupportAccess | null) {
  try {
    if (access) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(access)); else sessionStorage.removeItem(STORAGE_KEY);
  } catch { /* not kept */ }
}

/// R2 key "support" (frame 41:4488 / 38:3048) and the conversation behind it. A conversation opens
/// from this tab, from the link in an email, or from the bell for the account that wrote it.
export function SupportChat() {
  const params = useSearchParams();
  const reference = cleanReference(params.get("ref"));
  const payment = params.get("topic") === "payment";
  const { me, settling } = useAuth();
  const { networkKey } = useAgonNetwork();
  const [access, setAccess] = useState<SupportAccess | null>(null);
  const [ready, setReady] = useState(false);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    const open = () => {
      const { pathname, search, hash } = window.location;
      const link = supportLink(search, hash);
      const next = openAccess(link, readSaved());
      if (link?.key) {
        // The key opens the conversation, so it leaves the address bar as soon as it is read.
        save(next);
        window.history.replaceState(null, "", `${pathname}${search}`);
      }
      setAccess(next);
      setReady(true);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  const focusTitle = () => window.setTimeout(() => { window.scrollTo({ top: 0 }); document.getElementById(TITLE_ID)?.focus({ preventScroll: true }); }, 0);
  const back = me ? { href: "/account#help", label: "Back to Account" } : { href: "/agents", label: "Back to Explore" };

  if (!ready || settling) return <p role="status" className="px-[22px] pt-24 text-center text-[15px] text-[color:var(--r2-muted)]">Loading help</p>;

  const startNew = () => {
    save(null);
    if (params.has("ticket")) window.history.replaceState(null, "", window.location.pathname);
    setAccess(null); setWriting(true); focusTitle();
  };

  if (access && !access.accessToken && !me) return (
    <R2Page titleId={TITLE_ID} title="Sign in to read this" subtitle="Use the account that wrote to support." back={back}>
      <div className="grid gap-2">
        <R2Button href={loginHref(networkKey, `/support?ticket=${access.ticketId}`)}>Sign in <Arrow /></R2Button>
        <R2Button variant="text" onClick={startNew}>Start a new request</R2Button>
      </div>
    </R2Page>
  );

  if (access) return <Conversation key={`${access.ticketId} ${access.accessToken ?? ""}`} access={access} reference={reference} back={back} onNew={startNew} />;

  const title = payment ? "Payment help" : "Help and support";
  const safety = <R2Notice tone="waiting" title="Keep your details private">Share the order reference and what went wrong. Never share a sign-in code, password or recovery phrase.</R2Notice>;

  // Someone who came for a payment but brought no receipt is shown where to find it first.
  if (payment && me && !reference && !writing) return (
    <R2Page titleId={TITLE_ID} title={title} subtitle="Use the reference from your receipt." back={back}>
      {safety}
      <div className="mt-10 grid gap-2">
        <R2Button href="/work">Find my receipt <Arrow /></R2Button>
        <R2Button variant="text" onClick={() => { setWriting(true); focusTitle(); }}>Write to support</R2Button>
      </div>
    </R2Page>
  );

  return (
    <R2Page titleId={TITLE_ID} title={title} subtitle="Tell us what went wrong." back={back}>
      {safety}
      <RequestForm email={me?.email ?? ""} reference={reference} onCreated={(created) => { save(created); setAccess(created); focusTitle(); }} />
    </R2Page>
  );
}

function RequestForm({ email, reference, onCreated }: { email: string; reference: string | null; onCreated: (a: SupportAccess) => void }) {
  const [form, setForm] = useState<SupportForm>({ email, subject: "", message: "" });
  const [wrong, setWrong] = useState<ReturnType<typeof formProblems>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLFormElement>(null);
  const set = (key: keyof SupportForm) => (e: { target: { value: string } }) => { setForm((f) => ({ ...f, [key]: e.target.value })); setWrong((w) => ({ ...w, [key]: undefined })); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const problems = formProblems(form);
    setWrong(problems); setError(null);
    const first = Object.keys(problems)[0];
    if (first) { box.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }
    setBusy(true);
    try {
      onCreated(await createSupportTicket({ requesterEmail: form.email.trim(), subject: form.subject.trim(), message: withReference(form.message, reference) }));
    } catch (cause) { setError(supportTrouble(cause).text); setBusy(false); }
  }

  return (
    <form ref={box} onSubmit={(e) => void submit(e)} noValidate className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4">
      <TextField label="Your email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} value={form.email} onChange={set("email")} error={wrong.email} />
      <TextField label="What do you need help with?" name="subject" maxLength={140} value={form.subject} onChange={set("subject")} error={wrong.subject} />
      <AreaField label="What happened" name="message" rows={5} maxLength={MESSAGE_LIMIT} value={form.message} onChange={set("message")} error={wrong.message} />
      {reference ? <p className="break-all text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Reference {reference} is sent with your message.</p> : null}
      {error ? <R2Notice tone="error" role="alert" title="Not sent">{error}</R2Notice> : null}
      <R2Button type="submit" busy={busy}>{busy ? "Sending" : <>Send to support <Arrow /></>}</R2Button>
    </form>
  );
}

const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); };

function Conversation({ access, reference, back, onNew }: { access: SupportAccess; reference: string | null; back: { href: string; label: string }; onNew: () => void }) {
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [trouble, setTrouble] = useState<SupportTrouble | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await readSupportTicket(access.ticketId, access.accessToken);
      setTicket(r.ticket); setMessages(r.messages); setTrouble(null);
    } catch (cause) { setTrouble(supportTrouble(cause, !access.accessToken)); }
  }, [access]);

  const gone = trouble?.gone ?? false;
  useEffect(() => {
    if (gone) return;
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load, gone]);

  // A reference the conversation already holds is never sent twice.
  const unsent = reference && !messages.some((m) => m.body.includes(reference)) ? reference : null;
  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy || !draft.trim()) return;
    setBusy(true); setSendError(null);
    try {
      await sendSupportMessage(access.ticketId, access.accessToken, withReference(draft, unsent));
      setDraft("");
      await load();
      end.current?.scrollIntoView({ block: "center" });
    } catch (cause) { setSendError(supportTrouble(cause).text); } finally { setBusy(false); }
  }

  const status = statusView(ticket?.status);
  if (gone) return (
    <R2Page titleId={TITLE_ID} title="Help and support" back={back}>
      <R2Notice tone="attention" title="Conversation not found" role="alert">{trouble!.text}</R2Notice>
      <div className="mt-10"><R2Button onClick={onNew}>Start a new request <Arrow /></R2Button></div>
    </R2Page>
  );

  return (
    <R2Page titleId={TITLE_ID} title={ticket?.subject ?? "Your request"} subtitle={ticket ? status.text : trouble ? undefined : "Loading your conversation."} back={back} tag={ticket?.reference ?? access.reference ?? undefined}>
      {trouble ? <div className="mb-6 grid gap-2"><R2Notice tone="error" role="alert" title="Messages did not load">{trouble.text}</R2Notice><R2Button variant="text" onClick={() => void load()}>Try again</R2Button></div> : null}
      <div role="log" aria-label="Conversation" className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {messages.map((m) => {
          const mine = m.authorType === "user";
          return (
            <article key={m.messageId} className={`max-w-[88%] rounded-[20px] p-4 ${mine ? "justify-self-end bg-[color:var(--r2-accent-surface)]" : "justify-self-start bg-[color:var(--r2-soft)]"}`}>
              <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-[13px] leading-[18px] text-[color:var(--r2-muted)]"><span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">{authorLabel(m)}</span><time dateTime={m.createdAt}>{when(m.createdAt)}</time></p>
              <p dir="auto" className="mt-1 whitespace-break-spaces text-[16px] leading-[24px] text-ink [overflow-wrap:anywhere]">{m.body}</p>
            </article>
          );
        })}
        <div ref={end} />
      </div>
      {!ticket ? null : status.open ? (
        <form onSubmit={(e) => void send(e)} className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4">
          <AreaField label="Your reply" name="reply" rows={3} maxLength={MESSAGE_LIMIT} value={draft} onChange={(e) => setDraft(e.target.value)} />
          {unsent ? <p className="break-all text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Reference {unsent} is sent with your message.</p> : null}
          {sendError ? <R2Notice tone="error" role="alert" title="Not sent">{sendError}</R2Notice> : null}
          <R2Button type="submit" busy={busy} disabled={!draft.trim()}>{busy ? "Sending" : "Send"}</R2Button>
          <p className="text-center text-[13px] leading-[18px] text-[color:var(--r2-muted)]">The team's replies also go to your email.</p>
        </form>
      ) : null}
      {ticket && (ticket.status === "resolved" || ticket.status === "closed") ? <div className="mt-6"><R2Button variant={status.open ? "text" : "primary"} onClick={onNew}>Start a new request</R2Button></div> : null}
    </R2Page>
  );
}
