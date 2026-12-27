"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { AgonMark } from "@/components/redesign/AgonMark";
import { enteredThisSession, INTRO_OPEN_AT_MS, INTRO_PART_MS, introPlays } from "@/lib/agon/intro";

/// The opening over the landing page: two Agon marks meet, become the logo, and the screen parts
/// onto the page. It is in the page's first HTML and moves by CSS alone (globals.css, agon-intro),
/// so the page never shows before it, and it still clears if scripts are slow or fail.
/// A press or a key opens the page at once. It plays once in a browser session, and not at all
/// for people who turn motion off.
export function AgonIntro({ onOpen }: { onOpen: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const plays = useRef<boolean | null>(null);
  const open = useRef(onOpen);
  open.current = onOpen;
  const [gone, setGone] = useState(false);

  useLayoutEffect(() => {
    // Decided once, before the header marks this visit as entered.
    plays.current ??= introPlays({ entered: enteredThisSession(), forced: new URLSearchParams(window.location.search).get("intro") === "1" });
    const moving = plays.current ? root.current?.getAnimations({ subtree: true }) ?? [] : [];
    if (!moving.length) { setGone(true); return; }

    let timers: number[] = [];
    // The animations may have been running since before this script loaded, so follow their clock.
    const follow = () => {
      timers.forEach((t) => window.clearTimeout(t));
      const left = INTRO_OPEN_AT_MS - Math.max(...moving.map((a) => Number(a.currentTime ?? 0)));
      timers = [window.setTimeout(() => open.current(), Math.max(0, left)), window.setTimeout(() => setGone(true), Math.max(0, left + INTRO_PART_MS))];
    };
    const now = () => {
      stop();
      for (const a of moving) if (Number(a.currentTime ?? 0) < INTRO_OPEN_AT_MS) a.currentTime = INTRO_OPEN_AT_MS;
      follow();
    };
    const stop = () => { window.removeEventListener("pointerdown", now); window.removeEventListener("keydown", now); };
    window.addEventListener("pointerdown", now);
    window.addEventListener("keydown", now);
    follow();
    return () => { stop(); timers.forEach((t) => window.clearTimeout(t)); };
  }, []);

  if (gone) return null;
  return (
    <div ref={root} aria-hidden className="agon-intro">
      <span className="agon-intro-side agon-intro-left" />
      <span className="agon-intro-side agon-intro-right" />
      <span className="agon-intro-glow agon-intro-glow-a" />
      <span className="agon-intro-glow agon-intro-glow-b" />
      <span className="agon-intro-mark agon-intro-small"><AgonMark size={34} showWordmark={false} /></span>
      <span className="agon-intro-mark agon-intro-large"><AgonMark size={76} showWordmark={false} /></span>
      <span className="agon-intro-mark agon-intro-logo"><AgonMark /></span>
    </div>
  );
}
