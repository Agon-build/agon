"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useAuth } from "@/hooks/useAuth";
import { useHydrated } from "@/hooks/useHydrated";
import { markEntered } from "@/lib/agon/intro";
import { LANDING_NAV } from "@/lib/agon/landing";
import { R2_EASE } from "@/lib/agon/motion";
import { loginHref } from "@/lib/agon/network";

import css from "./landing.module.css";
import { Go, LandingLogo } from "./parts";

const MENU_ID = "landing-menu";

/// The landing page's own header: the boards draw it with four links and one button, so the app's
/// tabs, balance and account stay in the app.
export function LandingHeader() {
  const { networkKey } = useAgonNetwork();
  const { me } = useAuth();
  const signedIn = useHydrated() && Boolean(me);
  const still = useReducedMotion();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Any Agon page counts as having entered, so the opening does not play again in this session.
  useEffect(() => { markEntered(); }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <header ref={root} className={css.header}>
      <Link href="/welcome" aria-label="Agon home" className={css.home}><LandingLogo /></Link>
      <nav aria-label="Main" className={css.nav}>
        {LANDING_NAV.map((l) => <NavLink key={l.href} {...l} />)}
      </nav>
      <div className={css.headerEnd}>
        <Link href={signedIn ? "/" : loginHref(networkKey, "/")} className={`${css.pill} ${css.open}`}>Open Agon <Go /></Link>
        <button ref={button} type="button" className={css.menuButton} aria-expanded={open} aria-controls={MENU_ID} aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)}>
          <span aria-hidden data-open={open} className={css.menuLines} />
        </button>
      </div>
      <AnimatePresence>
        {open ? (
          <motion.nav
            id={MENU_ID} aria-label="Menu" className={css.menu}
            initial={still ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={still ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.16, ease: R2_EASE }}
          >
            {LANDING_NAV.map((l) => <NavLink key={l.href} {...l} onPick={() => setOpen(false)} />)}
          </motion.nav>
        ) : null}
      </AnimatePresence>
    </header>
  );
}

/// A place on this page is a plain anchor, so the browser moves the reading position there too.
function NavLink({ href, label, onPick }: { href: string; label: string; onPick?: () => void }) {
  return href.startsWith("#") ? <a href={href} onClick={onPick}>{label}</a> : <Link href={href} onClick={onPick}>{label}</Link>;
}
