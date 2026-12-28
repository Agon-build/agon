"use client";

import { animate, inView, useReducedMotion } from "framer-motion";
import { useLayoutEffect, useRef, type ReactNode } from "react";

import { R2_EASE } from "@/lib/agon/motion";

/// Plays a paper piece into place the first time a quarter of it is on screen. It is drawn finished
/// in the page's first HTML; only a piece still below the screen is folded away to wait. A visit
/// that opens at a section, or with motion turned off, never waits.
export function Reveal({ kind, className, children }: { kind: "receipt" | "rosette"; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();

  useLayoutEffect(() => {
    const el = box.current;
    const piece = el?.querySelector<HTMLElement>("[data-piece]");
    if (!el || !piece || still || window.location.hash || !("IntersectionObserver" in window)) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;

    const strip = kind === "receipt" ? piece.querySelector<HTMLElement>("[data-strip]") : null;
    const clear = () => { for (const part of [piece, strip]) part?.removeAttribute("style"); };
    if (kind === "receipt") {
      piece.style.opacity = "0";
      if (strip) strip.style.transform = "scaleX(0)";
    } else piece.style.transform = "rotate(-10deg) scale(0.96)";

    const running: { stop: () => void }[] = [];
    const stop = inView(el, () => {
      stop();
      if (kind === "receipt") {
        running.push(animate(piece, { opacity: [0, 1], y: [18, 0], scaleY: [0.72, 1], rotate: [-2, 0] }, { duration: 0.52, ease: R2_EASE }));
        if (strip) running.push(animate(strip, { scaleX: [0, 1] }, { duration: 0.26, delay: 0.36, ease: R2_EASE }));
      } else running.push(animate(piece, { rotate: [-10, 0], scale: [0.96, 1] }, { duration: 0.56, ease: R2_EASE }));
    }, { amount: 0.25 });
    return () => { stop(); running.forEach((r) => r.stop()); clear(); };
  }, [kind, still]);

  return <div ref={box} className={className}>{children}</div>;
}
