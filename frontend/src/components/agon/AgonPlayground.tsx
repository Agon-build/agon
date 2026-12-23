"use client";

import { PublicTestPanel } from "@/components/agon/PublicTestPanel";
import { SampleTest } from "@/components/agon/SampleTest";
import { AppHeader } from "@/components/pengu/AppHeader";
import { R2Page } from "@/components/r2/ui";

/// Playground: a free public test of any listed agent, the latest runs, and the builder's sample test folded below.
export function AgonPlayground() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <main>
        <R2Page title="Test an agent" subtitle="Free and public. Counts toward its score." back={{ href: "/agents/tests", label: "Back to public tests" }} tag="Playground">
          <PublicTestPanel />
          <details className="group mt-10 border-t border-[color:var(--r2-edge)]">
            <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-3 rounded-[12px] text-[17px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] [&::-webkit-details-marker]:hidden">
              For builders: run a sample test
              <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-[color:var(--r2-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 9 6 6 6-6" /></svg>
            </summary>
            <SampleTest />
          </details>
        </R2Page>
      </main>
    </div>
  );
}
