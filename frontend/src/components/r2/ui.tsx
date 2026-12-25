"use client";

import Link from "next/link";
import { useState } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";

/// Shared R2 pieces. Every page in the new flows is built from these so spacing,
/// type and controls stay the same across screens (agon-ui visual contract).

export function R2Page({ title, subtitle, back, tag, children, wide = false, titleId }: {
  title: string; subtitle?: ReactNode; back?: { href?: string; onClick?: () => void; label: string }; tag?: ReactNode; children: ReactNode; wide?: boolean; titleId?: string;
}) {
  return (
    <div className={`mx-auto w-full px-[22px] pb-16 pt-4 md:px-10 ${wide ? "max-w-[1200px]" : "max-w-[640px]"}`}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        {back ? (
          back.href ? (
            <Link href={back.href} aria-label={back.label} className="-ml-2 grid size-11 place-items-center rounded-[12px] text-ink hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]"><BackIcon /></Link>
          ) : (
            <button type="button" onClick={back.onClick} aria-label={back.label} className="-ml-2 grid size-11 place-items-center rounded-[12px] text-ink hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]"><BackIcon /></button>
          )
        ) : <span />}
        {tag ? <span className="text-right text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{tag}</span> : null}
      </div>
      <h1 id={titleId} tabIndex={-1} className="mt-4 text-balance break-words focus:outline-none text-[32px] font-bold leading-[36px] tracking-[-0.01em] text-ink">{title}</h1>
      {subtitle ? <p className="mt-2 text-[16px] leading-[22px] text-[color:var(--r2-muted)]">{subtitle}</p> : null}
      <div className="mt-6">{children}</div>
    </div>
  );
}

/// The large amount on a page. It never breaks across lines, where "USh 20,102" would read as
/// "20,10" and "2": a long one gets smaller until it fits the width it has.
export function R2Figure({ value, unit, size = 48, className = "", unitClass = "text-[15px] text-ink" }: { value: string; unit: ReactNode; size?: number; className?: string; unitClass?: string }) {
  return (
    <div className={`w-full min-w-0 [container-type:inline-size] ${className}`}>
      <p className="flex flex-wrap items-baseline gap-x-4">
        <span className="r2-num whitespace-nowrap font-bold leading-[1.1] text-ink" style={{ fontSize: `min(${size}px, calc(100cqi / ${(Math.max(value.length, 1) * 0.66).toFixed(2)}))` }}>{value}</span>
        <span className={unitClass}>{unit}</span>
      </p>
    </div>
  );
}

function BackIcon() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M19 12H6M11.5 6 5.5 12l6 6" /></svg>;
}

export function R2Button({ children, onClick, href, disabled, variant = "primary", type = "button", busy = false }: {
  children: ReactNode; onClick?: () => void; href?: string; disabled?: boolean; variant?: "primary" | "secondary" | "danger" | "text"; type?: "button" | "submit"; busy?: boolean;
}) {
  const solid = "r2-press inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[16px] px-5 py-2 text-center text-[16px] font-semibold [overflow-wrap:anywhere] disabled:cursor-not-allowed disabled:bg-[color:var(--r2-action-disabled)] disabled:text-[color:var(--r2-on-action-disabled)]";
  const base = variant === "primary"
    ? `${solid} bg-[color:var(--r2-action)] text-[color:var(--r2-on-action)] hover:bg-[color:var(--r2-action-hover)] active:bg-[color:var(--r2-action-press)]`
    : variant === "secondary"
      ? `${solid} border border-[color:var(--r2-stroke)] bg-transparent text-ink hover:bg-[color:var(--r2-soft)]`
    : variant === "danger"
      // Destructive or money-releasing choices (reject, freeze, delete). Never the default action on a screen.
      ? `${solid} bg-[color:var(--r2-error-solid)] text-[color:var(--r2-on-error)] active:bg-[color:var(--r2-error-solid-press)]`
      : "inline-flex min-h-11 w-full items-center justify-center rounded-[12px] px-4 text-[15px] font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] disabled:text-[color:var(--r2-on-action-disabled)]";
  const ring = variant === "danger" ? " focus-visible:ring-[color:var(--r2-error)]" : " focus-visible:ring-[color:var(--r2-action-focus)]";
  const focus = ring + " focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--r2-surface)]";
  if (href && !disabled) return <Link href={href} className={base + focus}>{children}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled || busy} aria-busy={busy || undefined} className={base + focus}>{children}</button>;
}

export function Arrow() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 12h13M13 6.5 18.5 12 13 17.5" /></svg>;
}

export function Chevron() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-[color:var(--r2-muted)]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m9 6 6 6-6 6" /></svg>;
}

export type Tone = "action" | "evidence" | "ok" | "attention" | "waiting" | "error";
const TONE: Record<Tone, { ink: string; surface: string }> = {
  action: { ink: "var(--r2-action)", surface: "var(--r2-accent-surface)" },
  evidence: { ink: "var(--r2-evidence)", surface: "var(--r2-evidence-surface)" },
  ok: { ink: "var(--r2-ok)", surface: "var(--r2-ok-surface)" },
  attention: { ink: "var(--r2-attention)", surface: "var(--r2-attention-surface)" },
  waiting: { ink: "var(--r2-waiting)", surface: "var(--r2-waiting-surface)" },
  error: { ink: "var(--r2-error)", surface: "var(--r2-error-surface)" },
};

export function IconTile({ tone = "waiting", children }: { tone?: Tone; children: ReactNode }) {
  return <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[14px]" style={{ background: TONE[tone].surface, color: TONE[tone].ink }}>{children}</span>;
}

/// One row in a continuous list: icon, title, one line of detail, chevron.
export function R2Row({ href, onClick, icon, tone, title, detail, trailing, disabled = false }: {
  href?: string; onClick?: () => void; disabled?: boolean; icon: ReactNode; tone?: Tone; title: ReactNode; detail?: ReactNode; trailing?: ReactNode;
}) {
  const inner = (
    <>
      <IconTile tone={tone}>{icon}</IconTile>
      <span className="min-w-0 flex-1 border-b border-[color:var(--r2-edge)] py-4">
        <span className="block break-words text-[16px] font-semibold leading-[22px] text-ink">{title}</span>
        {detail ? <span className="mt-0.5 block break-words text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{detail}</span> : null}
      </span>
      {trailing ?? (href || onClick ? <Chevron /> : null)}
    </>
  );
  const cls = "r2-press flex min-h-[72px] w-full items-center gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  if (onClick) return <button type="button" onClick={onClick} disabled={disabled} className={`${cls} disabled:cursor-not-allowed disabled:opacity-60`}>{inner}</button>;
  return <div className="flex min-h-[72px] items-center gap-4">{inner}</div>;
}

/// A callout with a status word; colour is never the only signal.
export function R2Notice({ tone, title, children, role }: { tone: Tone; title: string; children: ReactNode; role?: "status" | "alert" }) {
  return (
    <div role={role} className="rounded-[20px] p-5" style={{ background: TONE[tone].surface }}>
      <p className="text-[16px] font-semibold leading-[22px]" style={{ color: tone === "waiting" ? "var(--ink)" : TONE[tone].ink }}>{title}</p>
      <div className="mt-2 text-[15px] leading-[22px] text-ink">{children}</div>
    </div>
  );
}

/// A label and a tabular value on one line.
export function R2Line({ label, value, strong = false, divider = false }: { label: ReactNode; value: ReactNode; strong?: boolean; divider?: boolean }) {
  // dt/dd stay direct children of this div, which is a direct child of the <dl>.
  return (
    <div className={`flex items-baseline justify-between gap-4 py-2.5${divider ? " border-t border-[color:var(--r2-edge)]" : ""}`}>
      <dt className={`max-w-[60%] shrink-0 ${strong ? "text-[17px] font-semibold text-ink" : "text-[15px] text-[color:var(--r2-muted)]"}`}>{label}</dt>
      <dd className={`r2-num min-w-0 text-right ${strong ? "text-[17px] font-semibold" : "text-[15px] font-medium"} text-ink`}>{value}</dd>
    </div>
  );
}

/// A labelled one-line input in the R2 field box.
export function R2Field({ label, hint, mono = false, ...input }: { label: string; hint?: ReactNode; mono?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block min-w-0 rounded-[20px] border border-[color:var(--r2-stroke)] p-4 focus-within:ring-2 focus-within:ring-[color:var(--r2-action)]">
      <span className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{label}</span>
      <input {...input} className={`mt-1 block min-h-7 w-full bg-transparent text-[17px] leading-[24px] text-ink placeholder:text-[color:var(--r2-muted)] focus:outline-none ${mono ? "font-mono text-[15px]" : ""}`} />
      {hint ? <span className="mt-1 block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{hint}</span> : null}
    </label>
  );
}

/// A small text action that sits inside a row or card.
export function R2Inline({ children, onClick, disabled, href, danger = false, type = "button" }: { children: ReactNode; onClick?: () => void; disabled?: boolean; href?: string; danger?: boolean; type?: "button" | "submit" }) {
  const cls = `inline-flex min-h-11 min-w-11 items-center rounded-[12px] px-2 text-[15px] font-medium hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] disabled:cursor-not-allowed disabled:text-[color:var(--r2-on-action-disabled)] ${danger ? "text-[color:var(--r2-error)]" : "text-[color:var(--r2-action)]"}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled} className={cls}>{children}</button>;
}

/// Copies text and says so for a moment.
export function R2Copy({ text, label = "Copy", what }: { text: string; label?: string; what?: string }) {
  const [copied, setCopied] = useState(false);
  return <R2Inline onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}><span aria-live="polite">{copied ? "Copied" : label}</span>{what ? <span className="sr-only"> {what}</span> : null}</R2Inline>;
}

export function R2Section({ title, action, children, id }: { title: string; action?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className="mt-8">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id} className="min-w-0 [overflow-wrap:anywhere] text-[22px] font-semibold leading-[30px] text-ink">{title}</h2>
        {action}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}
