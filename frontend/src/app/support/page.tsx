import type { Metadata } from "next";
import { Suspense } from "react";

import { AppHeader } from "@/components/pengu/AppHeader";
import { SupportChat } from "@/components/support/SupportChat";

export const metadata: Metadata = { title: "Help and support", description: "Get help from the Agon guide or the team." };

export default function SupportPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Suspense><AppHeader /></Suspense>
      <main><Suspense><SupportChat /></Suspense></main>
    </div>
  );
}
