import { Suspense } from "react";
import type { Metadata } from "next";

import { AppHeader } from "@/components/pengu/AppHeader";
import { ModelsClient } from "./ModelsClient";

export const metadata: Metadata = { title: "AI models", description: "Ask an AI model directly and see the most it can cost before it runs." };

/// Direct model use (R2 group 4). The server says whether models are open; until then the page says so.
export default function ModelsPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <Suspense fallback={null}>
        <ModelsClient />
      </Suspense>
    </div>
  );
}
