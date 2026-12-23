"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { NavIcon } from "@/components/r2/NavIcon";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { navActive, type NavItem } from "@/lib/agon/nav";
import { networkHref } from "@/lib/agon/network";

/// The phone and tablet tab bar (R2 frames home 41:1093 / 38:89 and every 390 frame).
/// Fixed to the bottom with the safe area below it; wider screens use the header links.
export function AgonTabBar({ items }: { items: readonly NavItem[] }) {
  const pathname = usePathname() ?? "/";
  const { networkKey } = useAgonNetwork();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-[color:var(--r2-edge)] bg-[color:var(--r2-surface)] pb-[env(safe-area-inset-bottom)] xl:hidden">
      <ul className="mx-auto grid max-w-[640px]" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const active = navActive(item, pathname);
          return (
            <li key={item.href}>
              <Link
                href={networkHref(item.href, networkKey)}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-[12px] leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--r2-action)] ${active ? "font-semibold text-[color:var(--r2-action)]" : "text-[color:var(--r2-muted)]"}`}
              >
                {active ? <span aria-hidden className="absolute inset-x-5 top-0 h-[3px] rounded-b bg-[color:var(--r2-action)]" /> : null}
                <NavIcon name={item.icon} />
                <span className="max-w-full truncate px-1">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
