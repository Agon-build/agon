"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { AreaField, SelectField } from "@/components/agon/list/ListFields";
import { StaffButton, StaffEmpty, StaffError, StaffHeader, StaffTag } from "@/components/admin/ui";
import { R2Inline } from "@/components/r2/ui";
import { sentence } from "@/lib/agon/sign-in-copy";
import { assignStaffTicket, listStaffTickets, readStaffTicket, replyToStaffTicket, staffLogout, staffSession, updateStaffTicket, type SupportMessage, type SupportStaff, type SupportTicket } from "@/lib/support";
import { draftFor, isOpenTicket, staffAuthor, staffRole, TICKET_FILTERS, TICKET_PRIORITIES, TICKET_STATUSES, ticketStatus, type Draft } from "@/lib/support-staff";

const LOGIN = "/support/admin/login";
const idOf = (t: SupportTicket) => String(t.ticket_id ?? t.ticketId);
const say = (cause: unknown, fallback: string) => (cause instanceof Error ? sentence(cause.message) : fallback);
const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); };

export function SupportAdminWorkspace() {
  const router = useRouter();
  const [staff, setStaff] = useState<SupportStaff | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [selectedId, setSelectedId] = useState("");
  // Phones show the list or one conversation; wide screens show both.
  const [reading, setReading] = useState(false);
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = useRef("");
  const wanted = useRef("all");
  current.current = selectedId;
  wanted.current = filter;

  const loadList = useCallback(async () => {
    try {
      const result = await listStaffTickets(filter);
      if (wanted.current !== filter) return;
      setTickets(result.tickets);
      const first = result.tickets[0];
      if (first) setSelectedId((id) => id || idOf(first));
    } catch (cause) {
      if (cause instanceof Error && /sign-in/.test(cause.message)) router.replace(LOGIN);
      else setError(say(cause, "The requests did not load."));
    }
  }, [filter, router]);

  const loadSelected = useCallback(async () => {
    if (!selectedId) return;
    try {
      const result = await readStaffTicket(selectedId);
      // A slow answer for a ticket that is no longer open must not replace the open one.
      if (current.current !== selectedId) return;
      setSelected(result.ticket); setMessages(result.messages);
    } catch (cause) { if (current.current === selectedId) setError(say(cause, "This request did not load.")); }
  }, [selectedId]);

  useEffect(() => {
    staffSession().then((result) => { if (result.staff.mustChangePassword) router.replace(LOGIN); else setStaff(result.staff); }).catch(() => router.replace(LOGIN));
  }, [router]);
  useEffect(() => { if (staff) void loadList(); }, [staff, loadList]);
  useEffect(() => { if (staff) void loadSelected(); }, [staff, loadSelected]);
  useEffect(() => {
    if (!staff) return;
    const timer = window.setInterval(() => { void loadList(); void loadSelected(); }, 15_000);
    return () => window.clearInterval(timer);
  }, [staff, loadList, loadSelected]);

  const openCount = useMemo(() => (tickets ?? []).filter((t) => isOpenTicket(t.status)).length, [tickets]);
  const draft = draftFor(drafts, selectedId);
  const setDraft = (next: Partial<Draft>) => setDrafts((all) => ({ ...all, [selectedId]: { ...draftFor(all, selectedId), ...next } }));

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true); setError("");
    try { await action(); await Promise.all([loadList(), loadSelected()]); return true; }
    catch (cause) { setError(say(cause, "That did not work. Try again.")); return false; }
    finally { setBusy(false); }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const id = selectedId; const text = draft.text.trim();
    if (!id || !text || busy) return;
    // The words are cleared only once they are sent, and only for the ticket they were written on.
    if (await run(() => replyToStaffTicket(id, text, draft.internal))) setDrafts((all) => ({ ...all, [id]: { text: "", internal: false } }));
  }

  function open(id: string) {
    if (id !== selectedId) { setSelected(null); setMessages([]); setError(""); }
    setSelectedId(id); setReading(true); window.scrollTo({ top: 0 });
  }

  if (!staff) return <main className="min-h-screen bg-canvas text-ink"><StaffHeader title="Support team" /><p role="status" className="px-[22px] pt-24 text-center text-[15px] text-[color:var(--r2-muted)]">Loading</p></main>;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <StaffHeader title="Support team">
        <p className="hidden pr-2 text-right text-[13px] leading-[18px] text-[color:var(--r2-muted)] sm:block"><span className="block font-semibold text-ink">{staff.displayName}</span>{staffRole(staff.role)}</p>
        <R2Inline onClick={() => void staffLogout().catch(() => {}).finally(() => router.replace(LOGIN))}>Sign out</R2Inline>
      </StaffHeader>
      <main className="mx-auto grid w-full max-w-[1280px] grid-cols-[minmax(0,1fr)] gap-8 px-[22px] pb-16 pt-6 md:px-10 lg:grid-cols-[360px_minmax(0,1fr)]">
        <section aria-labelledby="inbox-title" className={reading ? "hidden lg:block" : ""}>
          <div className="flex items-baseline justify-between gap-4">
            <h1 id="inbox-title" className="text-[32px] font-bold leading-[36px] tracking-[-0.01em]">Inbox</h1>
            <span className="text-[15px] text-[color:var(--r2-muted)]">{openCount} not solved</span>
          </div>
          <div role="group" aria-label="Show" className="mt-4 flex flex-wrap gap-2">
            {TICKET_FILTERS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => { setFilter(id); setTickets(null); setError(""); }} className={`min-h-11 min-w-11 rounded-[12px] px-3 text-[14px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] ${filter === id ? "bg-[color:var(--r2-accent-surface)] text-[color:var(--r2-action)]" : "bg-[color:var(--r2-soft)] text-ink"}`}>{label}</button>
            ))}
          </div>
          {error && !reading ? <div className="mt-4 lg:hidden"><StaffError>{error}</StaffError></div> : null}
          <div className="mt-4">
            {tickets === null ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">{error ? "Requests did not load." : "Loading requests"}</p> : tickets.length === 0 ? <StaffEmpty>No requests here.</StaffEmpty> : (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">
                {tickets.map((ticket) => {
                  const id = idOf(ticket);
                  return (
                    <li key={id}>
                      <button type="button" aria-current={selectedId === id ? "true" : undefined} onClick={() => open(id)} className={`block w-full rounded-[16px] p-4 text-left hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] ${selectedId === id ? "lg:bg-[color:var(--r2-soft)]" : ""}`}>
                        <span className="line-clamp-2 text-[16px] font-semibold leading-[22px] text-ink [overflow-wrap:anywhere]">{ticket.subject}</span>
                        <span className="mt-1 block text-[13px] leading-[18px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]">{ticketStatus(ticket.status)}, {ticket.assigned_name ? `with ${ticket.assigned_name}` : "nobody on it yet"}</span>
                        <span className="block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{ticket.reference}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section aria-label="Conversation" className={`min-w-0 ${reading ? "" : "hidden lg:block"}`}>
          <div className="-ml-2 mb-2 lg:hidden"><R2Inline onClick={() => setReading(false)}>Back to inbox</R2Inline></div>
          {!selected ? (error ? <StaffError>{error}</StaffError> : <StaffEmpty>{selectedId ? "Loading the conversation" : "Choose a request to read it."}</StaffEmpty>) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-[22px] font-semibold leading-[30px] [overflow-wrap:anywhere]">{selected.subject}</h2>
                  <p className="mt-1 text-[15px] leading-[22px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]">{[selected.requester_name, selected.requester_email].filter(Boolean).join(", ")}</p>
                  <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{selected.reference}</p>
                </div>
                {!selected.assigned_staff_id ? <StaffButton variant="primary" disabled={busy} onClick={() => void run(() => assignStaffTicket(selectedId))}>Take this request</StaffButton> : <StaffTag>{selected.assigned_name ? `With ${selected.assigned_name}` : "Taken"}</StaffTag>}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <SelectField label="Status" value={selected.status} disabled={busy} onChange={(e) => void run(() => updateStaffTicket(selectedId, e.target.value))}>
                  {TICKET_STATUSES.some(([id]) => id === selected.status) ? null : <option value={selected.status} disabled>{ticketStatus(selected.status)}</option>}
                  {TICKET_STATUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </SelectField>
                <SelectField label="Priority" value={selected.priority} disabled={busy} onChange={(e) => void run(() => updateStaffTicket(selectedId, selected.status, e.target.value))}>
                  {TICKET_PRIORITIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </SelectField>
              </div>
              <div role="log" aria-label="Messages" className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3">
                {messages.map((m) => (
                  <article key={m.messageId} className={`max-w-[88%] rounded-[20px] p-4 ${m.visibility === "internal" ? "justify-self-end bg-[color:var(--r2-attention-surface)]" : m.authorType === "user" ? "justify-self-start bg-[color:var(--r2-soft)]" : "justify-self-end bg-[color:var(--r2-accent-surface)]"}`}>
                    <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-[13px] leading-[18px] text-[color:var(--r2-muted)]"><span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">{staffAuthor(m)}</span><time dateTime={m.createdAt}>{when(m.createdAt)}</time></p>
                    <p dir="auto" className="mt-1 whitespace-break-spaces text-[16px] leading-[24px] text-ink [overflow-wrap:anywhere]">{m.body}</p>
                  </article>
                ))}
              </div>
              <form onSubmit={(e) => void send(e)} className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3">
                <AreaField label={draft.internal ? "Internal note" : "Reply to the customer"} hint={draft.internal ? "Only the team sees this." : undefined} rows={4} maxLength={4000} value={draft.text} onChange={(e) => setDraft({ text: e.target.value })} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink"><input type="checkbox" checked={draft.internal} onChange={(e) => setDraft({ internal: e.target.checked })} className="size-5 accent-[color:var(--r2-action)]" />Internal note</label>
                  <StaffButton type="submit" variant="primary" disabled={busy || !draft.text.trim()}>{busy ? "Working" : draft.internal ? "Save note" : "Send reply"}</StaffButton>
                </div>
                {error ? <StaffError>{error}</StaffError> : null}
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
