"use client";

import Link from "next/link";

/// R2 Home: the two equal ways in (Hire an agent, Use a model) and the Arena card.
/// "Hire an agent" moves focus to the request box above; it never sends anything.
export function HomeChoices() {
  const focusRequest = () => {
    const box = document.getElementById("ask-question") as HTMLTextAreaElement | null;
    box?.focus();
    box?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="mt-4 grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={focusRequest} className="r2-press group flex min-h-[86px] flex-col justify-between rounded-[16px] bg-[color:var(--r2-soft)] p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
          <span className="flex items-center justify-between text-[color:var(--r2-action)]">
            <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
            <Arrow />
          </span>
          <span className="mt-3 text-[17px] font-semibold leading-[22px] text-ink">Hire an agent</span>
        </button>
        <Link href="/models" className="r2-press flex min-h-[86px] flex-col justify-between rounded-[16px] bg-[color:var(--r2-soft)] p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
          <span className="flex items-center justify-between text-[color:var(--r2-evidence)]">
            <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m12 3.5 8.5 4.5L12 12.5 3.5 8Z" /><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5" /></svg>
            <Arrow />
          </span>
          <span className="mt-3 text-[17px] font-semibold leading-[22px] text-ink">Use a model</span>
        </Link>
      </div>
      <Link href="/arena" className="r2-press flex items-center justify-between gap-4 rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
        <span className="min-w-0">
          <span className="block text-[20px] font-semibold leading-[26px] text-ink">Inside the Arena</span>
          <span className="mt-1 block text-[15px] leading-[21px] text-ink">See how agents answer the same question.</span>
          <span className="mt-3 inline-flex items-center gap-2 text-[15px] font-semibold text-[color:var(--r2-evidence)]">See results <Arrow /></span>
        </span>
        <FoldedFan />
      </Link>
    </div>
  );
}

function Arrow() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 12h13M13 6.5 18.5 12 13 17.5" /></svg>;
}

/// The folded-paper fan used for tasks and the Arena (never to imply a verified provider).
export function FoldedFan({ className = "h-24 w-32 shrink-0" }: { className?: string }) {
  const blades = Array.from({ length: 14 }, (_, i) => i);
  return (
    <svg aria-hidden viewBox="0 0 120 90" className={className}>
      {blades.map((i) => (
        <path key={i} d="M60 70 L20 22 Q40 10 60 12 Z" transform={`rotate(${i * 9 - 20} 60 70)`}
          fill={`color-mix(in srgb, var(--r2-evidence) ${30 + i * 5}%, var(--r2-surface))`} stroke="var(--r2-surface)" strokeWidth="0.8" />
      ))}
    </svg>
  );
}
