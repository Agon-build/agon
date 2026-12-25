"use client";

import { useEffect, useId, useRef, useState } from "react";

import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { IconTile, R2Inline } from "@/components/r2/ui";
import { useNotifications } from "@/hooks/useNotifications";
import { useMoney } from "@/hooks/useMoney";
import { noticeLook, timeAgo } from "@/lib/agon/notifications-r2";
import { plainMoney } from "@/lib/agon/plain-money";
import { staysUntilAcknowledged, type AppNotification } from "@/lib/notifications";
import { IS_AGON_DEPLOYMENT } from "@/lib/product";
import { setSoundMuted } from "@/lib/sounds";

const ICON_BUTTON = "grid size-11 shrink-0 place-items-center rounded-[12px] text-ink hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";

/// Bell in the top nav: an unread count and a panel with the feed. The hook plays
/// the chime. Renders nothing when the operator is not signed in.
export function NotificationBell() {
  const { items, unread, status, refresh, markRead, markAllRead, clearAll, acknowledge, setSound, isSignedIn } = useNotifications();
  const [open, setOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    setSound(soundOn); // notification chime
    setSoundMuted(!soundOn); // all other UI sounds
  }, [soundOn, setSound]);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onPress = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onPress);
    return () => document.removeEventListener("pointerdown", onPress);
  }, [open]);

  if (!isSignedIn) return null;

  const close = () => { setOpen(false); bell.current?.focus(); };
  // An action can remove the button that was pressed; focus stays in the panel.
  const act = (run: () => void) => { run(); panel.current?.focus(); };
  const clearable = items.some((n) => !staysUntilAcknowledged(n));

  return (
    <div
      ref={root} className="relative"
      onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); close(); } }}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    >
      <button
        ref={bell} type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`} className={`relative ${ICON_BUTTON}`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4a5 5 0 0 0-5 5c0 4-1.2 5.4-2.1 6.3-.4.4-.2 1.2.5 1.2h13.2c.7 0 .9-.8.5-1.2C18.2 14.4 17 13 17 9a5 5 0 0 0-5-5ZM10 19.5a2.2 2.2 0 0 0 4 0" />
        </svg>
        {unread > 0 ? (
          <span aria-hidden className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-[color:var(--r2-action)] px-1 text-[11px] font-semibold leading-none text-[color:var(--r2-on-action)]">{unread > 9 ? "9+" : unread}</span>
        ) : null}
      </button>

      {open ? (
        // Phones and tablets keep the bottom tab bar clear; wide screens have none.
        <div
          ref={panel} id={id} role="dialog" aria-labelledby={`${id}-title`} tabIndex={-1}
          className="fixed inset-x-3 top-[4.5rem] z-modal flex max-h-[calc(100dvh-10rem-env(safe-area-inset-bottom))] flex-col overflow-hidden rounded-[20px] border border-[color:var(--r2-stroke)] bg-[color:var(--r2-surface)] focus:outline-none sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[400px] xl:max-h-[min(640px,calc(100dvh-6rem))]"
        >
          <div className="shrink-0 border-b border-[color:var(--r2-edge)] pb-2 pl-4 pr-2 pt-2">
            <div className="flex items-center justify-between gap-3">
              <h2 id={`${id}-title`} className="text-[20px] font-semibold leading-[26px] text-ink">Notifications</h2>
              <button type="button" onClick={close} aria-label="Close notifications" className={ICON_BUTTON}>
                <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            {unread > 0 || clearable ? (
              <div className="-ml-2 flex flex-wrap text-[color:var(--r2-action)]">
                {unread > 0 ? <R2Inline onClick={() => act(() => void markAllRead())}>Mark all read</R2Inline> : null}
                {clearable ? <R2Inline onClick={() => act(() => void clearAll())}>Clear all</R2Inline> : null}
              </div>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {status === "failed" ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2 text-[15px] leading-[22px] text-ink">
                {items.length > 0 ? "Could not refresh." : "Notifications did not load."}
                <R2Inline onClick={() => act(() => void refresh())}>Try again</R2Inline>
              </div>
            ) : null}
            {items.length > 0 ? (
              <ul>
                {items.map((n) => <Row key={n.id} n={n} onRead={() => void markRead(n.id)} onLeave={() => setOpen(false)} onAcknowledge={() => acknowledge(n.id)} onDone={() => panel.current?.focus()} />)}
              </ul>
            ) : status !== "failed" ? (
              <p role="status" className="px-4 py-8 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">
                {status === "loading" ? "Loading notifications." : IS_AGON_DEPLOYMENT ? "Nothing yet. Hires, deliveries and payments land here." : "Nothing yet. Wins, invites and training updates land here."}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between border-t border-[color:var(--r2-edge)] px-2 py-1">
            <R2Inline onClick={() => setSoundOn((s) => !s)}>{soundOn ? "Sound on" : "Sound off"}</R2Inline>
            {IS_AGON_DEPLOYMENT ? <span onClick={() => setOpen(false)}><R2Inline href="/account#deliveries">Delivery preferences</R2Inline></span> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Row({ n, onRead, onLeave, onAcknowledge, onDone }: { n: AppNotification; onRead: () => void; onLeave: () => void; onAcknowledge: () => Promise<boolean>; onDone: () => void }) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const { inText } = useMoney();
  const look = noticeLook(n.kind, n.severity, n.outcome);
  const inner = (
    <>
      <IconTile tone={look.tone}><ExploreIcon name={look.icon} /></IconTile>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className={`min-w-0 flex-1 text-[15px] leading-[21px] text-ink [overflow-wrap:anywhere] ${n.read ? "" : "font-semibold"}`}>{plainMoney(n.title)}</span>
          {n.read ? null : <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[color:var(--r2-action)]"><span className="sr-only">Unread</span></span>}
        </span>
        {n.body ? <span className="mt-1 line-clamp-3 text-[13px] leading-[18px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]">{plainMoney(n.body.replace(/You paid [\d.,]+ USDC/g, inText))}</span> : null}
        <span className="mt-1 block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">
          {n.severity === "critical" ? <span className="font-semibold text-[color:var(--r2-error)]">Critical · </span> : null}{timeAgo(n.createdAt, Date.now())}
        </span>
      </span>
    </>
  );
  const cls = "flex w-full items-start gap-3 px-4 py-4 text-left";
  const press = `${cls} hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--r2-action)]`;
  const save = async () => {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    if (await onAcknowledge()) return onDone();
    setFailed(true);
    setSaving(false);
  };

  return (
    <li className="border-b border-[color:var(--r2-edge)] last:border-0">
      {/* A full page load: Home reads the job in the address only when it starts. */}
      {n.href ? <a href={n.href} onClick={() => { onRead(); onLeave(); }} className={press}>{inner}</a>
        : n.read ? <div className={cls}>{inner}</div>
        : <button type="button" onClick={() => { onRead(); onDone(); }} className={press}>{inner}</button>}
      {staysUntilAcknowledged(n) ? (
        <div className="flex flex-wrap items-center justify-between pb-2 pl-[72px] text-[13px] leading-[18px]">
          {failed ? <span role="alert" className="text-[color:var(--r2-error)]">That did not save. Try again.</span> : <span className="text-[color:var(--r2-muted)]">Stays until you acknowledge it.</span>}
          <span className="-ml-2"><R2Inline onClick={() => void save()}>{saving ? "Saving" : "Acknowledge"}</R2Inline></span>
        </div>
      ) : null}
    </li>
  );
}
