"use client";

import { useId, useState, type ReactNode } from "react";

import { AgonMark } from "@/components/redesign/AgonMark";
import { ThemeToggle } from "@/components/redesign/ThemeToggle";
import { R2Copy, type Tone } from "@/components/r2/ui";

/// Shared pieces for the team's own screens (admin console and support inbox): the same R2 colours,
/// type and corners as the product, with tighter spacing because these screens hold more at once.

export function StaffHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-[color:var(--r2-edge)] bg-[color:var(--r2-surface)]">
      <div className="mx-auto flex min-h-16 w-full max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-1 px-[22px] py-2 md:px-10">
        <AgonMark />
        <p className={`text-[15px] font-medium text-[color:var(--r2-muted)] ${children ? "hidden sm:block" : ""}`}>{title}</p>
        <div className="ml-auto flex items-center gap-1">{children}<ThemeToggle className="text-[color:var(--r2-action)]" /></div>
      </div>
    </header>
  );
}

export function StaffButton({ children, onClick, disabled, variant = "secondary", type = "button" }: { children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "secondary" | "danger"; type?: "button" | "submit" }) {
  const look = variant === "primary"
    ? "bg-[color:var(--r2-action)] text-[color:var(--r2-on-action)] hover:bg-[color:var(--r2-action-hover)]"
    : variant === "danger"
      ? "border border-[color:var(--r2-error)] text-[color:var(--r2-error)] hover:bg-[color:var(--r2-error-surface)]"
      : "border border-[color:var(--r2-stroke)] text-ink hover:bg-[color:var(--r2-soft)]";
  return <button type={type} onClick={onClick} disabled={disabled} className={`inline-flex min-h-11 items-center justify-center rounded-[12px] px-4 py-2 text-center text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--r2-surface)] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-[color:var(--r2-action-disabled)] disabled:text-[color:var(--r2-on-action-disabled)] ${look}`}>{children}</button>;
}

/// One outlined block with a heading, a line of explanation and its content.
export function StaffCard({ title, note, action, children, level = 2 }: { title: ReactNode; note?: ReactNode; action?: ReactNode; children?: ReactNode; level?: 2 | 3 }) {
  const id = useId();
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={id} className="min-w-0 rounded-[20px] border border-[color:var(--r2-edge)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <Heading id={id} className="min-w-0 text-[18px] font-semibold leading-[26px] text-ink [overflow-wrap:anywhere]">{title}</Heading>
        {action}
      </div>
      {note ? <p className="mt-1 text-[14px] leading-[20px] text-[color:var(--r2-muted)]">{note}</p> : null}
      {children ? <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">{children}</div> : null}
    </section>
  );
}

/// Hidden until opened: the exact codes and rarely used tools.
export function StaffDetails({ title, children, plain = false }: { title: string; children: ReactNode; plain?: boolean }) {
  return (
    <details className={plain ? "border-t border-[color:var(--r2-edge)]" : "rounded-[20px] border border-[color:var(--r2-edge)] px-5"}>
      <summary className="flex min-h-14 cursor-pointer items-center rounded-[12px] text-[15px] font-medium text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">{title}</summary>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 pb-5">{children}</div>
    </details>
  );
}

const TONES: Record<Tone, string> = { action: "accent", evidence: "evidence", ok: "ok", attention: "attention", waiting: "waiting", error: "error" };
export function StaffTag({ tone = "waiting", children }: { tone?: Tone; children: ReactNode }) {
  return <span className="inline-flex shrink-0 items-center rounded-[8px] px-2 py-0.5 text-[13px] font-medium leading-[20px]" style={{ background: `var(--r2-${TONES[tone]}-surface)`, color: tone === "waiting" ? "var(--ink)" : `var(--r2-${tone})` }}>{children}</span>;
}

/// Label and value pairs. A long code breaks inside its own column and can be copied.
export function StaffFacts({ rows }: { rows: readonly (readonly [label: string, value: ReactNode, copy?: string])[] }) {
  return (
    <dl className="divide-y divide-[color:var(--r2-edge)]">
      {rows.map(([label, value, copy]) => (
        <div key={label} className="flex items-center justify-between gap-4 py-2.5 text-[15px] leading-[22px]">
          <dt className="max-w-[45%] shrink-0 text-[color:var(--r2-muted)]">{label}</dt>
          <dd className="flex min-w-0 items-center justify-end gap-1 text-right font-medium tabular-nums text-ink"><span className="min-w-0 [overflow-wrap:anywhere]">{value}</span>{copy ? <R2Copy text={copy} what={label.toLowerCase()} /> : null}</dd>
        </div>
      ))}
    </dl>
  );
}

export function StaffStats({ items }: { items: readonly { label: string; value: ReactNode; tone?: Tone }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
      {items.map((x) => (
        <div key={x.label} className="min-w-0 rounded-[16px] bg-[color:var(--r2-soft)] p-4">
          <dt className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{x.label}</dt>
          <dd className="mt-1 text-[20px] font-semibold leading-[26px] tabular-nums [overflow-wrap:anywhere]" style={{ color: x.tone ? `var(--r2-${x.tone})` : "var(--ink)" }}>{x.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function StaffEmpty({ children }: { children: ReactNode }) {
  return <p className="text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{children}</p>;
}

export function StaffError({ children }: { children: ReactNode }) {
  return <p role="alert" className="text-[15px] font-medium leading-[22px] text-[color:var(--r2-error)] [overflow-wrap:anywhere]">{children}</p>;
}

export function StaffDone({ children }: { children: ReactNode }) {
  return <p role="status" className="text-[15px] font-medium leading-[22px] text-[color:var(--r2-ok)] [overflow-wrap:anywhere]">{children}</p>;
}

/// Asks once more, in place, before an action that is hard to undo. The question names its target.
export function StaffAsk({ label, question, yes, onYes, disabled, variant = "secondary" }: { label: string; question: string; yes: string; onYes: () => void; disabled?: boolean; variant?: "primary" | "secondary" | "danger" }) {
  const [asking, setAsking] = useState(false);
  if (!asking || disabled) return <StaffButton variant={variant} disabled={disabled} onClick={() => setAsking(true)}>{label}</StaffButton>;
  return (
    <div role="group" aria-label={label} className="grid w-full gap-3 rounded-[16px] bg-[color:var(--r2-attention-surface)] p-4">
      <p role="alert" className="text-[15px] leading-[22px] text-ink [overflow-wrap:anywhere]">{question}</p>
      <div className="flex flex-wrap gap-2">
        <StaffButton onClick={() => setAsking(false)}>Go back</StaffButton>
        <StaffButton variant={variant === "danger" ? "danger" : "primary"} onClick={() => { setAsking(false); onYes(); }}>{yes}</StaffButton>
      </div>
    </div>
  );
}
