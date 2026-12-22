"use client";

import type { ReactNode } from "react";

import { AppHeader } from "@/components/pengu/AppHeader";
import { R2Page } from "@/components/r2/ui";
import type { ServiceRow } from "@/lib/agon/shop-r2";

/// Every R2 Shop page: header, the test money tag, the page, and the rate source credit
/// the open rate feed asks for.
export function ShopFrame({ title, subtitle, back, children, titleId }: {
  title: string; subtitle?: ReactNode; back?: { href?: string; onClick?: () => void; label: string }; children: ReactNode; titleId?: string;
}) {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <R2Page title={title} subtitle={subtitle} back={back} tag="Test money" titleId={titleId}>
        {children}
        <p className="mt-10 text-center text-[13px] text-[color:var(--r2-muted)]">
          <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-[color:var(--r2-muted)] hover:text-ink">Rates By Exchange Rate API</a>
        </p>
      </R2Page>
    </div>
  );
}

/// A labelled text box in the R2 field style (the same box as the models request).
export function ShopField({ id, label, value, onChange, multiline = false, maxLength, required = false, hint }: {
  id: string; label: string; value: string; onChange: (v: string) => void; multiline?: boolean; maxLength: number; required?: boolean; hint?: string;
}) {
  const cls = "mt-2 block w-full bg-transparent text-[17px] leading-[24px] text-ink focus:outline-none";
  return (
    <label htmlFor={id} className="block rounded-[20px] border border-[color:var(--r2-stroke)] p-4 focus-within:ring-2 focus-within:ring-[color:var(--r2-action)]">
      <span className="text-[13px] text-[color:var(--r2-muted)]">{label}{required ? "" : " (optional)"}</span>
      {multiline
        ? <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={4} maxLength={maxLength} required={required} className={`${cls} resize-y`} />
        : <input id={id} value={value} onChange={(e) => onChange(e.target.value)} maxLength={maxLength} required={required} className={`${cls} min-h-7`} />}
      {hint ? <span className="mt-2 block text-[13px] text-[color:var(--r2-muted)]">{hint}</span> : null}
    </label>
  );
}

/// A choice between a few options, shown as buttons in a row.
export function ShopChoice({ legend, name, value, options, onChange }: {
  legend: string; name: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void;
}) {
  return (
    <fieldset>
      <legend className="text-[15px] text-[color:var(--r2-muted)]">{legend}</legend>
      <div className={`mt-2 grid gap-2 ${options.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
        {options.map((o) => (
          <label key={o.value} className={`r2-press flex min-h-11 cursor-pointer items-center justify-center rounded-[12px] border px-2 text-center text-[15px] font-medium focus-within:ring-2 focus-within:ring-[color:var(--r2-action)] ${value === o.value ? "border-[color:var(--r2-action)] bg-[color:var(--r2-accent-surface)] text-ink" : "border-[color:var(--r2-edge)] text-[color:var(--r2-muted)]"}`}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/// The warm folded fan on the preview card (frame "Fold / 3"): dark brown to yellow.
function WarmFan({ className }: { className: string }) {
  const stops = ["#5B2C1B", "#7A3A22", "#9C4A2A", "#BE5C30", "#DB7139", "#EE8A45", "#F6A257", "#FAB867", "#FCCB76", "#FDD983", "#FEE38F", "#F5D97A"];
  return (
    <svg aria-hidden viewBox="0 0 120 90" className={className}>
      {Array.from({ length: 20 }, (_, i) => (
        <path key={i} d="M60 70 L18 24 Q38 8 60 10 Z" transform={`rotate(${i * 8.5 - 30} 60 70)`}
          fill={stops[Math.min(stops.length - 1, Math.floor((i / 20) * stops.length))]} stroke="#FFE6CF" strokeWidth="0.7" />
      ))}
    </svg>
  );
}

/// The order's preview card (frames sample and review): the buyer's own line on the warm card.
/// It opens the file when there is one; otherwise it leads to the preview problem screen.
export function ShopPreviewCard({ headline, label, href, onClick, action }: { headline: string; label: string; href?: string; onClick?: () => void; action: string }) {
  const inner = (
    <>
      <WarmFan className="pointer-events-none absolute -right-6 top-2 h-[150px] w-[200px]" />
      <span className="relative block max-w-[60%] text-[33px] font-bold leading-[36px] tracking-[-0.045em] text-[#5B2C1B] [overflow-wrap:anywhere]">{headline}</span>
      <span className="relative mt-4 block max-w-[72%] whitespace-pre-wrap text-[14px] font-medium leading-[19px] text-[#5B2C1B]">{label}</span>
      <span className="sr-only">{action}</span>
      <span aria-hidden className="absolute bottom-[19px] right-[20px] grid size-[49px] place-items-center rounded-full bg-[#FFF8FA] text-[#211C21]"><ShopIcon name="photo" /></span>
    </>
  );
  const cls = "r2-press relative block min-h-[182px] w-full overflow-hidden rounded-[18px] bg-[#FFE6CF] p-[18px] pt-[39px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--r2-surface)]";
  if (href) return <a href={href} target="_blank" rel="noreferrer" className={cls}>{inner}</a>;
  return <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

export function ShopLoading() {
  return <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading</p>;
}

const PATHS: Record<ServiceRow["icon"] | "bag" | "globe", ReactNode> = {
  video: <path d="M8 6.5v11l9-5.5-9-5.5Z" />,
  photo: <><rect x="4" y="5" width="16" height="14" rx="2" /><path d="m4 16 5-5 4 4 2-2 5 5" /><circle cx="15.5" cy="9.5" r="1.5" /></>,
  pen: <path d="M5 19h4L19 9l-4-4L5 15v4ZM13 7l4 4" />,
  book: <path d="M4 6.5C6.5 5 9.5 5 12 7c2.5-2 5.5-2 8-.5V18c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5V6.5ZM12 7v11.5" />,
  sheet: <><path d="M7 3.5h7l4 4v13H7z" /><path d="M10 11h5M10 14.5h5M10 18h3" /></>,
  box: <path d="m12 3.5 8 4.5v8l-8 4.5L4 16V8l8-4.5ZM4 8l8 4.5L20 8M12 12.5v8" />,
  bag: <path d="M6 8h12l-1 12H7L6 8Zm3 0a3 3 0 0 1 6 0" />,
  globe: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.5 2.5 2.5 13.5 0 16M12 4c-2.5 2.5-2.5 13.5 0 16" /></>,
};

export function ShopIcon({ name }: { name: keyof typeof PATHS }) {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">{PATHS[name]}</svg>;
}
