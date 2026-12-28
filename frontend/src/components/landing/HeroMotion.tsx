"use client";

import { useAnimate, useMotionValue, useReducedMotion, useSpring, useTransform, motion } from "framer-motion";
import type { PointerEvent, ReactNode } from "react";

import { AgonIntro } from "@/components/agon/AgonIntro";
import { R2_EASE } from "@/lib/agon/motion";

import css from "./landing.module.css";

const SPRING = { stiffness: 140, damping: 24 };
const REACH = 6;

/// The hero with its paper shapes. Everything is drawn at rest in the page's first HTML and only
/// moves when the opening parts, so a return visit, a slow script or no script shows it finished.
export function HeroMotion({ children }: { children: ReactNode }) {
  const [scope, animate] = useAnimate<HTMLElement>();
  const still = useReducedMotion();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const x = useSpring(px, SPRING);
  const y = useSpring(py, SPRING);
  const backX = useTransform(x, (v) => -v);
  const backY = useTransform(y, (v) => -v);

  function play() {
    if (still || !scope.current) return;
    animate("[data-hero=line]", { opacity: [0, 1], y: [18, 0] }, { duration: 0.46, ease: R2_EASE });
    animate("[data-hero=ticket]", { opacity: [0, 1], y: [14, 0], rotate: [-2.9, 0] }, { duration: 0.52, delay: 0.09, ease: R2_EASE });
    animate("[data-hero=fan]", { scale: [0.96, 1], rotate: [-4, 0] }, { duration: 0.72, ease: R2_EASE });
    animate("[data-hero=helix]", { scale: [0.96, 1], rotate: [4, 0] }, { duration: 0.72, ease: R2_EASE });
  }

  function follow(e: PointerEvent<HTMLElement>) {
    if (still || e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    px.set(((e.clientX - box.left) / box.width - 0.5) * 2 * REACH);
    py.set(((e.clientY - box.top) / box.height - 0.5) * 2 * REACH);
  }
  function rest() { px.set(0); py.set(0); }

  return (
    <>
      <AgonIntro onOpen={play} />
      <section ref={scope} aria-labelledby="hero-title" className={css.hero} onPointerMove={follow} onPointerLeave={rest}>
        <div aria-hidden className={css.art}>
          <motion.div className={css.fan} style={{ x, y }}><div data-hero="fan" /></motion.div>
          <motion.div className={css.helix} style={{ x: backX, y: backY }}><div data-hero="helix" /></motion.div>
        </div>
        {children}
      </section>
    </>
  );
}
