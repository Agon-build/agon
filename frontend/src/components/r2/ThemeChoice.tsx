"use client";

import { useThemePreference } from "@/hooks/useThemePreference";
import { THEME_OPTIONS } from "@/lib/theme";

/// Appearance (frames appearance 41:1592 / 41:854, systempref 41:7110 / 41:920).
/// A radio group: Dark, Light, System. Choosing one only repaints the page.
export function ThemeChoice({ headingId = "appearance-heading" }: { headingId?: string }) {
  const { preference, dark, choose } = useThemePreference();
  return (
    <div role="radiogroup" aria-labelledby={headingId} className="divide-y divide-[color:var(--r2-edge)]">
      {THEME_OPTIONS.map((option) => {
        const selected = preference === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => choose(option.value)}
            className="r2-press flex min-h-[72px] w-full items-center gap-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]"
          >
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[color:var(--r2-soft)] text-[color:var(--r2-muted)]">
              <ThemeGlyph value={option.value} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold leading-[22px] text-ink">{option.label}</span>
              <span className="block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">
                {option.value === "auto" && selected ? `${option.hint}. Now ${dark ? "dark" : "light"}.` : option.hint}
              </span>
            </span>
            {selected ? (
              <span className="flex items-center gap-1 text-[13px] font-medium text-[color:var(--r2-ok)]">
                <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                <span className="sr-only">Selected</span>
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function ThemeGlyph({ value }: { value: string }) {
  if (value === "dark") return <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M19.5 14.4A7.7 7.7 0 0 1 9.6 4.5a7.8 7.8 0 1 0 9.9 9.9Z" /></svg>;
  if (value === "light") return <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="3.5" /><path d="M12 2.5v3M12 18.5v3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M2.5 12h3M18.5 12h3" /></svg>;
  return <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4.5" width="18" height="12" rx="2" /><path d="M9 20h6M12 16.5V20" /></svg>;
}
