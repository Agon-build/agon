"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

import { SignInFlow } from "@/components/r2/SignInFlow";

/// The sign-in dialog: a full screen on phones, a card on wider screens. It is drawn at the end
/// of the page, so the sticky header and the tab bar can never sit on top of it.
export function LoginModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const reduce = useReducedMotion();
  const titleId = useId();
  const [mounted, setMounted] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => setMounted(true), []);

  // Read what opened it before the first field takes focus, so focus can go back there on close.
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; opener.current?.focus({ preventScroll: true }); };
  }, [open]);

  function keepKeysInside(e: KeyboardEvent<HTMLDivElement>) {
    // Keys stay in the dialog, so Escape is answered here; the window listener covers focus outside it.
    e.stopPropagation();
    if (e.key === "Escape") { onClose(); return; }
    if (e.key !== "Tab") return;
    const stops = [...e.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled])")];
    const first = stops[0]; const last = stops[stops.length - 1];
    if (!first || !last) return;
    const at = document.activeElement;
    if (e.shiftKey && (at === first || !stops.includes(at as HTMLElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  }

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div className="fixed inset-0 z-modal overflow-y-auto overscroll-contain bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.18 }}
          onClick={(e) => { e.stopPropagation(); onClose(); }}>
          <div className="flex min-h-full items-stretch justify-center sm:items-center sm:p-6">
            <div role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()} onKeyDown={keepKeysInside}
              className="w-full bg-[color:var(--r2-surface)] text-ink sm:max-w-[480px] sm:rounded-[24px] sm:border sm:border-[color:var(--r2-edge)]">
              <SignInFlow titleId={titleId} focusOnOpen leave={{ onClick: onClose, label: "Close sign-in" }} />
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
