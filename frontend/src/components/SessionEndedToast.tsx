"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { IS_AGON_DEPLOYMENT } from "@/lib/product";

/// Surfaces a small "session ended" toast when the auth context clears
/// the cookie on a stale-wallet or wallet-switch detection. Without
/// this, the only signal to the user was "the login button reappeared
/// silently" which reads as a bug instead of a recovery. Auto-dismisses
/// after 8s; user can also click to dismiss.

const AUTO_DISMISS_MS = 8000;

export function SessionEndedToast() {
  const { sessionEndedReason, clearSessionEndedReason } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!sessionEndedReason) {
      setOpen(false);
      return;
    }
    setOpen(true);
    const t = setTimeout(() => {
      setOpen(false);
      clearSessionEndedReason();
    }, AUTO_DISMISS_MS);
    return () => clearTimeout(t);
  }, [sessionEndedReason, clearSessionEndedReason]);

  if (!open || !sessionEndedReason) return null;

  if (IS_AGON_DEPLOYMENT) return (
    <div role="status" className="fixed inset-x-[22px] bottom-20 z-[var(--z-toast)] mx-auto flex max-w-[420px] items-center justify-between gap-3 rounded-[20px] border border-[color:var(--r2-edge)] bg-[color:var(--r2-surface)] py-3 pl-5 pr-3 text-ink shadow-[0_8px_24px_rgba(0,0,0,0.18)] xl:bottom-6">
      <div className="min-w-0">
        <p className="text-[16px] font-semibold leading-[22px]">You were signed out</p>
        <p className="mt-0.5 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{sessionEndedReason}</p>
      </div>
      <button
        type="button"
        onClick={() => { setOpen(false); clearSessionEndedReason(); }}
        className="inline-flex min-h-11 shrink-0 items-center rounded-[12px] px-3 text-[15px] font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]"
      >
        Close
      </button>
    </div>
  );

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 z-[var(--z-toast)] -translate-x-1/2"
    >
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          clearSessionEndedReason();
        }}
        className="flex items-center gap-3 border border-ink bg-canvas-2 px-4 py-2.5 font-mono text-[12px] uppercase tracking-[0.12em] text-ink shadow-[0_8px_24px_rgba(26,22,18,0.18)] hover:bg-canvas-3"
      >
        <span aria-hidden className="text-accent">■</span>
        <span className="text-ink-3">SESSION ENDED</span>
        <span className="text-ink normal-case tracking-normal">{sessionEndedReason}</span>
        <span className="text-ink-3">×</span>
      </button>
    </div>
  );
}
