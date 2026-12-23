"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/// Opens the help page from any Agon screen. It sits above the tab bar and under the header's
/// menus; the word shows only where the page leaves room beside it. Phones do not get it,
/// and neither does the help page itself.
export function AgonHelpButton() {
  if (usePathname() === "/support") return null;
  return (
    <Link
      href="/support"
      aria-label="Agon help"
      className="r2-press fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-10 hidden h-12 min-w-12 sm:inline-flex sm:right-6 xl:bottom-6 items-center justify-center gap-2 rounded-full border border-[color:var(--r2-stroke)] bg-[color:var(--r2-surface)] text-[15px] font-semibold text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--r2-surface)] min-[1600px]:px-4"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M9.6 9.3a2.5 2.5 0 1 1 4 2c-1.1.8-1.6 1.3-1.6 2.5" />
        <path d="M12 16.8h.01" strokeWidth="2.2" />
      </svg>
      <span className="hidden min-[1600px]:inline">Help</span>
    </Link>
  );
}
