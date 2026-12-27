"use client";

import { animate, AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { BLADES } from "@/components/r2/HomeChoices";
import { IconTile } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { LANDING } from "@/lib/agon/landing";
import { R2_EASE } from "@/lib/agon/motion";

const S = LANDING.sample;
/// How long each step stays, in milliseconds: Ask, Match, Price, Answer.
const HOLD = [4200, 3400, 4000, 5600] as const;
const LAST = HOLD.length - 1;
const SPRING = { type: "spring", stiffness: 260, damping: 28 } as const;
const RISE = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 } };
const rise = (delay: number) => ({ ...RISE, transition: { duration: 0.45, ease: R2_EASE, delay } });
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-evidence)]";

/// The landing page's sample hire: one card goes from the request to the agent, the price and the
/// answer, over the fan. It is an example and calls nothing. It can be paused, any step can be
/// opened, and with reduced motion it stays still on the answer.
export function SampleHire() {
  const reduced = useReducedMotion() ?? false;
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box, { amount: 0.3 });
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const playing = !paused && !reduced && inView;

  useEffect(() => { if (reduced) setStep(LAST); }, [reduced]);
  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => setStep((s) => (s + 1) % HOLD.length), HOLD[step]);
    return () => window.clearTimeout(t);
  }, [playing, step]);

  return (
    <div ref={box} role="group" aria-label="Example of a hire" className="relative isolate overflow-hidden rounded-[28px] bg-[color:var(--r2-evidence-surface)] px-3 pb-3 pt-8 md:px-10 md:pt-12">
      <p className="sr-only">{S.summary}</p>
      <OpeningFan step={step} still={reduced} />
      <div aria-hidden className="relative mx-auto flex h-[372px] w-full max-w-[400px] flex-col rounded-[24px] border border-[color:var(--r2-edge)] bg-[color:var(--r2-surface)] p-5 shadow-[0_24px_60px_-24px_rgba(43,29,79,.45)]">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-semibold text-ink">New hire</span>
          <span className="rounded-full bg-[color:var(--r2-soft)] px-3 py-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Example</span>
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={step} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.18, ease: R2_EASE }} className="flex min-h-0 flex-1 flex-col">
            {step === 0 ? <Ask /> : (
              <>
                <motion.p {...rise(0)} className="mt-4 rounded-[16px] bg-[color:var(--r2-soft)] px-4 py-3 text-[15px] leading-[21px] text-ink">{S.short}</motion.p>
                {step === 1 ? <Match still={reduced} /> : step === 2 ? <Price /> : <Answer />}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="relative mx-auto mt-3 flex w-full max-w-[400px] items-center gap-1">
        <ol className="grid flex-1 grid-cols-4 gap-1">
          {S.steps.map((label, i) => (
            <li key={label}>
              <button type="button" aria-label={`Show step ${i + 1}: ${label}`} aria-current={i === step ? "step" : undefined}
                onClick={() => { setPaused(true); setStep(i); }}
                className={`flex min-h-11 w-full flex-col justify-center gap-1.5 rounded-[8px] text-left text-[13px] leading-[18px] ${i === step ? "font-semibold text-ink" : "text-[color:var(--r2-muted)] hover:text-ink"} ${FOCUS}`}>
                <span aria-hidden className="block h-1 w-full overflow-hidden rounded-full bg-[color:var(--r2-surface)]">
                  <motion.span key={`${step}-${playing}`} className="block h-full origin-left rounded-full bg-[color:var(--r2-evidence)]"
                    initial={{ scaleX: i < step || (i === step && !playing) ? 1 : 0 }} animate={{ scaleX: i <= step ? 1 : 0 }}
                    transition={i === step && playing ? { duration: HOLD[i]! / 1000, ease: "linear" } : { duration: 0 }} />
                </span>
                {label}
              </button>
            </li>
          ))}
        </ol>
        {reduced ? null : (
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play the example" : "Pause the example"} className={`grid size-11 shrink-0 place-items-center rounded-full text-[color:var(--r2-evidence)] hover:bg-[color:var(--r2-surface)] ${FOCUS}`}>
            <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor">{paused ? <path d="M8 5.5v13l10.5-6.5Z" /> : <path d="M7 5.5h3.5v13H7ZM13.5 5.5H17v13h-3.5Z" />}</svg>
          </button>
        )}
      </div>
    </div>
  );
}

/// The request writes itself, then the send button is pressed.
function Ask() {
  const words = S.request.split(" ");
  return (
    <>
      <p className="mt-5 text-[22px] font-bold leading-[28px] tracking-[-0.02em] text-ink">What do you need done?</p>
      <div className="mt-4 flex min-h-0 flex-1 flex-col justify-between rounded-[20px] border border-[color:var(--r2-stroke)] p-4">
        <p className="text-[16px] leading-[24px] text-ink">
          {words.map((w, i) => <motion.span key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.12, delay: 0.3 + i * 0.1 }}>{w} </motion.span>)}
        </p>
        <motion.span animate={{ scale: [1, 0.86, 1] }} transition={{ duration: 0.35, delay: 3.4, ease: R2_EASE }} className="ml-auto grid size-11 place-items-center rounded-full bg-[color:var(--r2-action)] text-[color:var(--r2-on-action)]">
          <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
        </motion.span>
      </div>
    </>
  );
}

/// The highlight passes over the agents and settles on the one that fits.
function Match({ still }: { still: boolean }) {
  const [at, setAt] = useState(still ? 0 : 2);
  useEffect(() => {
    if (still) return;
    const timers = [window.setTimeout(() => setAt(1), 700), window.setTimeout(() => setAt(0), 1300)];
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [still]);
  return (
    <ul className="relative mt-3">
      {/* One highlight that slides from row to row; rows are 70 px apart. */}
      <motion.li initial={{ y: at * 70, opacity: 0 }} animate={{ y: at * 70, opacity: 1 }} transition={SPRING} className="absolute inset-x-0 top-0 h-[66px] rounded-[18px] border-2 border-[color:var(--r2-evidence)] bg-[color:var(--r2-evidence-surface)]" />
      {S.agents.map((a, i) => (
        <motion.li key={a.name} {...rise(0.08 + i * 0.09)} className="relative mb-1 flex h-[66px] items-center gap-3 px-3">
          <span className="relative"><IconTile tone={i === at ? "evidence" : "waiting"}><ExploreIcon name={a.icon} /></IconTile></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-[16px] font-semibold leading-[22px] text-ink">{a.name}</span>
            <span className="block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{a.does}</span>
          </span>
          {i === 0 && at === 0 ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...SPRING, delay: still ? 0 : 0.25 }} className="relative text-[color:var(--r2-evidence)]"><Tick /></motion.span> : null}
        </motion.li>
      ))}
    </ul>
  );
}

function Agent({ children }: { children: ReactNode }) {
  return (
    <motion.div {...rise(0.06)} className="mt-4 flex items-center gap-3">
      <IconTile tone="evidence"><ExploreIcon name={S.agents[0].icon} /></IconTile>
      <span className="min-w-0"><span className="block text-[16px] font-semibold leading-[22px] text-ink">{S.agents[0].name}</span><span className="block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{children}</span></span>
    </motion.div>
  );
}

function Price() {
  const { lines } = useMoney();
  const { parts, total } = lines([S.price, S.fee], S.total);
  return (
    <>
      <Agent>Full price before you pay</Agent>
      <motion.p {...rise(0.18)} className="mt-3 flex flex-wrap items-baseline gap-x-2"><span className="r2-num text-[40px] font-bold leading-[46px] tracking-[-0.03em] text-ink">{total}</span><span className="text-[15px] text-ink">test money</span></motion.p>
      <motion.p {...rise(0.28)} className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Agent {parts[0]}, Agon fee {parts[1]}</motion.p>
      <motion.div {...rise(0.38)} className="mt-auto">
        <motion.span animate={{ scale: [1, 0.96, 1] }} transition={{ duration: 0.35, delay: 3, ease: R2_EASE }} className="grid h-[52px] place-items-center rounded-[16px] bg-[color:var(--r2-action)] text-[16px] font-semibold text-[color:var(--r2-on-action)]">Pay {total}</motion.span>
      </motion.div>
    </>
  );
}

function Answer() {
  const most = Math.max(...S.offers.map((o) => o.total));
  return (
    <>
      <Agent>Answered</Agent>
      <motion.div {...rise(0.16)} className="mt-3 rounded-[18px] bg-[color:var(--r2-ok-surface)] p-4">
        <p className="text-[18px] font-bold leading-[24px] text-ink">{S.answer}</p>
        <ul className="mt-3 grid gap-2.5">
          {S.offers.map((o, i) => (
            <li key={o.name} className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 text-[13px] leading-[18px] text-ink">
              <span>{o.name}</span>
              <span className="h-2 overflow-hidden rounded-full bg-[color:var(--r2-surface)]">
                <motion.span className={`block h-full origin-left rounded-full ${i === 0 ? "bg-[color:var(--r2-ok)]" : "bg-[color:var(--r2-stroke)]"}`} initial={{ scaleX: 0 }} animate={{ scaleX: o.total / most }} transition={{ duration: 0.8, ease: R2_EASE, delay: 0.4 + i * 0.12 }} />
              </span>
              <span className="r2-num font-semibold">NGN {o.total.toLocaleString("en-US")}</span>
            </li>
          ))}
        </ul>
      </motion.div>
      <motion.p {...rise(0.7)} className="mt-auto flex items-center gap-2 text-[13px] leading-[18px] text-[color:var(--r2-ok)]"><Tick /> Receipt saved in My work</motion.p>
    </>
  );
}

const Tick = () => <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;

/// Blades spread evenly to both sides, so the fan stays above the step labels.
const lean = (i: number) => (i - (BLADES.length - 1) / 2) * 7;

/// The fan opens blade by blade once, then leans a little with each step.
function OpeningFan({ step, still }: { step: number; still: boolean }) {
  const blades = useRef<(SVGPathElement | null)[]>([]);
  useEffect(() => {
    const set = (open: number) => blades.current.forEach((b, i) => b?.setAttribute("transform", `rotate(${lean(i) * open} 75 70)`));
    if (still) { set(1); return; }
    const run = animate(0, 1, { type: "spring", stiffness: 38, damping: 11, delay: 0.25, onUpdate: set });
    return () => run.stop();
  }, [still]);
  return (
    <motion.svg aria-hidden viewBox="8 2 134 96" className="pointer-events-none absolute left-1/2 top-[-34px] overflow-visible -z-10 w-[620px] max-w-none opacity-80 md:w-[760px]"
      initial={false} animate={{ rotate: still ? 0 : (step - 1.5) * 4, x: "-50%" }} transition={{ type: "spring", stiffness: 60, damping: 16 }}>
      {BLADES.map((fill, i) => (
        <path key={i} ref={(el) => { blades.current[i] = el; }} d="M75 70 71.2 11Q71.2 8 75 8 78.8 8 78.8 11Z" transform={`rotate(${lean(i)} 75 70)`} fill={fill} stroke="#FFFFFF" strokeWidth="0.7" strokeLinejoin="round" />
      ))}
    </motion.svg>
  );
}
