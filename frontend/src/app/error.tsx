"use client";

import { useEffect } from "react";

import { AppHeader } from "@/components/pengu/AppHeader";
import { R2Button, R2Page } from "@/components/r2/ui";
import { reportEvent } from "@/lib/report";

/// A page that failed while showing. A caught error never reaches ErrorReporter, so it is sent here.
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportEvent("client_error", { level: "error", message: error.message, context: { digest: error.digest } });
  }, [error]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <main>
        <R2Page title="This page stopped working" subtitle="Try again. If it keeps happening, tell support.">
          <div className="space-y-3">
            <R2Button onClick={reset}>Try again</R2Button>
            <R2Button variant="secondary" href="/support">Write to support</R2Button>
          </div>
          {error.digest ? <p className="mt-6 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Error code {error.digest}</p> : null}
        </R2Page>
      </main>
    </div>
  );
}
