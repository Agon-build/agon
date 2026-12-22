"use client";

/// Newer and Older for a list read a page at a time. Hidden when there is only one page.
export function Pager({ page, hasMore, onPage, label }: { page: number; hasMore: boolean; onPage: (page: number) => void; label: string }) {
  if (page <= 1 && !hasMore) return null;
  const btn = "min-h-11 min-w-11 rounded-[12px] px-2 font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] disabled:text-[color:var(--r2-on-action-disabled)]";
  return (
    <nav aria-label={label} className="mt-4 flex items-center gap-4 text-[15px]">
      <button type="button" disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))} className={btn}>Newer</button>
      <span className="text-[color:var(--r2-muted)]">Page {page}</span>
      <button type="button" disabled={!hasMore} onClick={() => onPage(page + 1)} className={btn}>Older</button>
    </nav>
  );
}
