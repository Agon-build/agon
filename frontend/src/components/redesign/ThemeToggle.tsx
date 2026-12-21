"use client";

import { useThemePreference } from "@/hooks/useThemePreference";
import { nextThemePreference, themeLabel } from "@/lib/theme";

type ThemeToggleProps = {
  className?: string;
  /// Show the current setting as a word next to the icon ("Theme · System").
  withLabel?: boolean;
};

/**
 * Compact theme control for the shared chrome. It cycles Dark, Light and System
 * (stored as "auto"). The accessible label names the current setting and the next one.
 */
export function ThemeToggle({ className = "", withLabel = false }: ThemeToggleProps) {
  const { preference, dark, choose } = useThemePreference();
  const current = themeLabel(preference);
  const next = themeLabel(nextThemePreference(preference));
  const label = preference === "auto"
    ? `Theme: System, currently ${dark ? "dark" : "light"}. Switch to ${next}.`
    : `Theme: ${current}. Switch to ${next}.`;

  return (
    <button
      type="button"
      onClick={() => choose(nextThemePreference(preference))}
      aria-label={label}
      title={`Theme: ${current}`}
      className={`inline-flex h-11 min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-[12px] px-2 text-ink transition-colors hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${className}`}
    >
      {preference === "auto" ? <DaylightIcon dark={dark} /> : dark ? <MoonIcon /> : <SunIcon />}
      {withLabel ? <span className="text-[14px] font-medium">{current}</span> : null}
    </button>
  );
}

function DaylightIcon({ dark }: { dark: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square">
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2.5v3M12 18.5v3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M2.5 12h3M18.5 12h3" />
      <path d={dark ? "M17.5 4.8a6.8 6.8 0 0 0 2.2 12.8 7.5 7.5 0 0 1-2.2-12.8Z" : "M17.5 4.8a6.8 6.8 0 0 1 2.2 12.8 7.5 7.5 0 0 0-2.2-12.8Z"} />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square">
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2.5v3M12 18.5v3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M2.5 12h3M18.5 12h3M4.8 19.2l2.1-2.1M17.1 6.9l2.1-2.1" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" strokeLinejoin="miter">
      <path d="M19.5 14.4A7.7 7.7 0 0 1 9.6 4.5a7.8 7.8 0 1 0 9.9 9.9Z" />
    </svg>
  );
}
