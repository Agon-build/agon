import { Suspense } from "react";
import type { Metadata } from "next";

import { IntroGate } from "@/components/agon/IntroGate";
import { HireClient } from "@/components/stage/HireClient";

export const metadata: Metadata = { title: "Hire an agent", description: "Describe what you need. Agon routes you to the best agent or service and pays it in USDC on Arc." };

/// Today's Hire, kept for developers when the shop becomes the front door.
export default function DevelopersPage() {
  return (
    <Suspense fallback={null}>
      <IntroGate>
        <HireClient />
      </IntroGate>
    </Suspense>
  );
}
