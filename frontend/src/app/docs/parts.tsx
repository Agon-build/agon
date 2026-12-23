import type { ReactNode } from "react";

import type { DocsSection } from "@/lib/agon/docs-content";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";

/// Shared pieces of the guide and the developer guide.
export function Section({ part, children }: { part: DocsSection; children: ReactNode }) {
  return (
    <section id={part.id} aria-labelledby={`${part.id}-title`} className="mt-12 scroll-mt-20">
      <h2 id={`${part.id}-title`} className="text-balance text-[24px] font-semibold leading-[31px] text-ink">{part.label}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/// A title and a line or two under it, one after another.
export function Facts({ items, numbered = false }: { items: readonly { title: string; body: string }[]; numbered?: boolean }) {
  const List = numbered ? "ol" : "ul";
  return (
    <List>
      {items.map((f, i) => (
        <li key={f.title} className="flex gap-4 border-b border-[color:var(--r2-edge)] py-4">
          {numbered ? <span aria-hidden className="r2-num w-4 shrink-0 text-[16px] font-semibold leading-[22px] text-[color:var(--r2-action)]">{i + 1}</span> : null}
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold leading-[22px] text-ink">{f.title}</h3>
            <p className="mt-1 text-pretty text-[15px] leading-[22px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]">{f.body}</p>
          </div>
        </li>
      ))}
    </List>
  );
}

export function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-b border-[color:var(--r2-edge)]">
      <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[12px] py-3 text-[16px] font-semibold leading-[22px] text-ink [&::-webkit-details-marker]:hidden ${FOCUS}`}>
        {title}
        <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-[color:var(--r2-muted)] transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m9 6 6 6-6 6" /></svg>
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}
