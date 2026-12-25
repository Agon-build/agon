import type { Metadata } from "next";

import { AppHeader } from "@/components/pengu/AppHeader";
import { R2Button, R2Page } from "@/components/r2/ui";

export const metadata: Metadata = { title: "Page not found" };

/// Any address Agon does not have. No frame draws it.
export default function NotFound() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <main>
        <R2Page title="Page not found" subtitle="The link may be old or mistyped.">
          <div className="space-y-3">
            <R2Button href="/agents">Browse agents</R2Button>
            <R2Button variant="secondary" href="/">Go to Home</R2Button>
          </div>
        </R2Page>
      </main>
    </div>
  );
}
