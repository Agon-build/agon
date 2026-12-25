"use client";

import { GeistSans } from "geist/font/sans";
import "../styles/tokens.css";
import "./globals.css";

import { ThemeScript } from "@/components/ThemeScript";
import { AgonMark } from "@/components/redesign/AgonMark";
import { R2Button, R2Page } from "@/components/r2/ui";
import { IS_AGON_DEPLOYMENT } from "@/lib/product";

/// Shown when the site frame itself fails, so it brings its own page and uses no shared header.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" suppressHydrationWarning data-agon={IS_AGON_DEPLOYMENT ? "" : undefined} className={GeistSans.variable}>
      <head>
        <title>Agon is not loading</title>
        <ThemeScript />
      </head>
      <body>
        <div className="min-h-screen bg-canvas text-ink">
          <header className="flex h-16 items-center border-b border-[color:var(--r2-edge)] px-[22px] md:px-10"><AgonMark /></header>
          <main>
            <R2Page title="Agon is not loading" subtitle="Try again in a moment.">
              <R2Button onClick={reset}>Try again</R2Button>
            </R2Page>
          </main>
        </div>
      </body>
    </html>
  );
}
