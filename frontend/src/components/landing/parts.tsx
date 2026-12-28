import type { ReactNode } from "react";

import css from "./landing.module.css";

/// Agon's mark and name in the landing page's own ink, as the approved boards draw them.
export function LandingLogo() {
  return (
    <span className={css.logo}>
      <svg viewBox="0 0 32 32" aria-hidden focusable="false">
        <polygon points="0,0 26,0 32,6 32,32 0,32" fill="var(--logo-ink)" />
        <g fill="var(--logo-paper)">
          <polygon points="3,28 8,28 14,9 11,9" />
          <polygon points="21,9 18,9 24,28 29,28" />
          <rect x="8" y="19" width="16" height="3" />
        </g>
        <rect x="14.5" y="19" width="3" height="3" fill="var(--logo-ink)" />
      </svg>
      <span className={css.wordmark}>Agon</span>
    </span>
  );
}

export function Go({ down = false }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false" className={down ? css.down : css.go} fill="none" stroke="currentColor" strokeWidth={down ? 2.3 : 2.45} strokeLinecap="round" strokeLinejoin="round">
      <path d={down ? "M12 2V22M3 13L12 22L21 13" : "M4 20L20 4M4 4H20V20"} />
    </svg>
  );
}

/// The small label over each section, after its paper seal.
export function Label({ children }: { children: ReactNode }) {
  return <p className={css.label}><span aria-hidden className={css.seal} />{children}</p>;
}
