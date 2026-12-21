import { HIRE_STEPS_RAIL } from "@/lib/agon/hire-layout";

/// Ask, Choose, Pay, Answer. A bar on top of each step fills as the hire moves on.
export function PhaseRail({ step, working }: { step: 0 | 1 | 2 | 3; working: boolean }) {
  return (
    <ol aria-label="Progress" className="grid grid-cols-4">
      {HIRE_STEPS_RAIL.map((label, i) => {
        const state = i < step ? "done" : i === step ? "now" : "next";
        return (
          <li
            key={label}
            aria-current={state === "now" ? "step" : undefined}
            className={`relative flex min-h-11 items-center gap-2 border-t-[3px] pr-2 pt-3 transition-colors duration-200 motion-reduce:transition-none ${state === "now" ? "border-t-[color:var(--r2-action)]" : state === "done" ? "border-t-[color:var(--r2-ok)]" : "border-t-[color:var(--r2-edge)]"} ${state === "now" && working && i === 2 ? "agon-preview-scan" : ""}`}
          >
            {state === "done" ? (
              <svg aria-hidden viewBox="0 0 24 24" className="size-4 text-[color:var(--r2-ok)]" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            ) : (
              <span className={`r2-num text-[13px] font-semibold ${state === "now" ? "text-[color:var(--r2-action)]" : "text-[color:var(--r2-muted)]"}`}>{i + 1}</span>
            )}
            <span className={`text-[14px] ${state === "next" ? "text-[color:var(--r2-muted)]" : state === "now" ? "font-semibold text-ink" : "text-ink"}`}>
              {label}{state === "done" ? <span className="sr-only">, done</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
