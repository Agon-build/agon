"use client";

import Link from "next/link";

import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { IconTile, R2Inline, R2Row, R2Section } from "@/components/r2/ui";
import type { HomeShortcut, HomeTask } from "@/lib/agon/home-r2";
import type { HireCategoryId } from "@/lib/agon/stage-types";

/// R2 Home on phones: the two equal ways in. "Hire an agent" moves focus to the request box above; it never sends anything.
/// While AI model replies are off, the second way in is the list of agents.
export function HomeChoices({ models }: { models: boolean }) {
  const focusRequest = () => {
    const box = document.getElementById("ask-question") as HTMLTextAreaElement | null;
    box?.focus();
    box?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="mt-4 grid grid-cols-2 gap-3 md:hidden">
      <button type="button" onClick={focusRequest} className="r2-press group flex min-h-[86px] flex-col justify-between rounded-[16px] bg-[color:var(--r2-soft)] p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
        <span className="flex items-center justify-between text-[color:var(--r2-action)]">
          <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          <span className="text-[color:var(--r2-muted)]"><Arrow /></span>
        </span>
        <span className="mt-3 text-[17px] font-semibold leading-[22px] text-ink">Hire an agent</span>
      </button>
      <Link href={models ? "/models" : "/agents"} className="r2-press flex min-h-[86px] flex-col justify-between rounded-[16px] bg-[color:var(--r2-soft)] p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
        <span className="flex items-center justify-between text-[color:var(--r2-evidence)]">
          <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m12 3.5 8.5 4.5L12 12.5 3.5 8Z" /><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5" /></svg>
          <span className="text-[color:var(--r2-muted)]"><Arrow /></span>
        </span>
        <span className="mt-3 text-[17px] font-semibold leading-[22px] text-ink">{models ? "Use a model" : "Explore agents"}</span>
      </Link>
    </div>
  );
}

/// The shortcuts under the request box from tablet width up.
export function HomeShortcuts({ items, disabled, onPick }: { items: HomeShortcut[]; disabled: boolean; onPick: (id: HireCategoryId) => void }) {
  const cls = "r2-press flex min-h-11 flex-col items-start gap-2 rounded-[12px] text-left text-[15px] leading-[20px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] disabled:cursor-not-allowed disabled:opacity-60 lg:flex-row lg:items-center lg:gap-3";
  return (
    <nav aria-label="Shortcuts" className="mt-8 hidden grid-cols-4 gap-4 md:grid">
      {items.map((s) => {
        const inner = <><IconTile tone={s.tone}><ExploreIcon name={s.icon} /></IconTile>{s.title}</>;
        return s.href
          ? <Link key={s.key} href={s.href} className={cls}>{inner}</Link>
          : <button key={s.key} type="button" disabled={disabled} onClick={() => onPick(s.category!)} className={cls}>{inner}</button>;
      })}
    </nav>
  );
}

/// `wide`: the card has the row to itself, so it stays short and its sentence keeps to one line.
export function ArenaCard({ wide = false }: { wide?: boolean }) {
  return (
    <Link href="/arena" className={`r2-press relative block min-h-[148px] overflow-hidden rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-[18px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] md:p-[22px] ${wide ? "" : "md:min-h-[295px]"}`}>
      <FoldedFan className={`pointer-events-none absolute -right-12 top-2.5 h-[118px] w-[150px] min-[380px]:-right-[9px] ${wide ? "" : "md:-right-7 md:top-[120px] md:h-[192px] md:w-[244px] lg:-right-5"}`} />
      <span className={`relative block max-w-[172px] ${wide ? "md:max-w-[420px]" : "md:max-w-[210px]"}`}>
        <span className="block text-[20px] font-semibold leading-[26px] text-ink md:text-[24px] md:leading-[30px]">Inside the Arena</span>
        <span className="mt-1 block text-[15px] leading-[21px] text-ink md:mt-3">See how agents answer the same question.</span>
        <span className="mt-3 inline-flex items-center gap-2 text-[15px] font-semibold text-[color:var(--r2-evidence)]">See results <Arrow /></span>
      </span>
    </Link>
  );
}

/// "Try a task": an example goes into the request box for the person to read and send.
export function TryTasks({ tasks, disabled, onFill }: { tasks: HomeTask[]; disabled: boolean; onFill: (text: string) => void }) {
  return (
    <R2Section id="try-heading" title="Try a task" action={<R2Inline href="/agents">See all</R2Inline>}>
      <ul>
        {tasks.map((t) => (
          <li key={t.key}><R2Row href={t.href} onClick={t.fill ? () => onFill(t.fill!) : undefined} disabled={disabled} icon={<ExploreIcon name={t.icon} />} tone={t.tone} title={t.title} detail={t.detail} /></li>
        ))}
      </ul>
    </R2Section>
  );
}

function Arrow() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 12h13M13 6.5 18.5 12 13 17.5" /></svg>;
}

/// The folded-paper fan used for tasks and the Arena (never to imply a verified provider).
/// It is one drawing in both themes, so its colours are its own and not theme tokens.
const FAN = [["#2B1D4F", 6], ["#6240D8", 6], ["#A78BFA", 6], ["#E6DCFF", 5]] as const;
export const BLADES = FAN.flatMap(([fill, n]) => Array.from({ length: n }, () => fill));
export function FoldedFan({ className = "h-24 w-32 shrink-0" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="8 2 122 96" className={className}>
      <path d="M76 70 122 29 130 26V64Z" fill="#E6DCFF" />
      <path d="M76 70 130 64V96L76 79Z" fill="#CEC3E4" />
      {BLADES.map((fill, i) => (
        <path key={i} d="M75 70 71.2 11Q71.2 8 75 8 78.8 8 78.8 11Z" transform={`rotate(${i * 7 - 108.5} 75 70)`} fill={fill} stroke="#FFFFFF" strokeWidth="0.7" strokeLinejoin="round" />
      ))}
    </svg>
  );
}
