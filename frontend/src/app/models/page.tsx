import { Suspense } from "react";
import type { Metadata } from "next";

import { AppHeader } from "@/components/pengu/AppHeader";
import { R2Button, R2Notice, R2Page } from "@/components/r2/ui";
import { modelPreviewEnabled } from "@/lib/agon/model-preview";
import { ModelsClient } from "./ModelsClient";

export const metadata: Metadata = { title: "AI models", description: "Use an AI model directly and see the most it can cost before it runs." };

/// Direct model use (R2 group 4). No provider backend exists yet, so production shows an
/// honest unavailable page. NEXT_PUBLIC_AGON_MODEL_PREVIEW=on opens the example preview,
/// which never calls a provider and never moves money.
export default function ModelsPage() {
  if (!modelPreviewEnabled(process.env.NEXT_PUBLIC_AGON_MODEL_PREVIEW)) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <R2Page title="AI models" subtitle="Use a model directly, with the price shown first." back={{ href: "/", label: "Back to Home" }}>
        <R2Notice tone="waiting" title="Not available yet">You can&apos;t run a model on Agon yet. Hiring an agent works today.</R2Notice>
        <div className="mt-8 grid gap-2">
          <R2Button href="/">Hire an agent</R2Button>
          <R2Button variant="text" href="/agents">Explore agents</R2Button>
        </div>
      </R2Page>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <Suspense fallback={null}>
        <ModelsClient />
      </Suspense>
    </div>
  );
}
