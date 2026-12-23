import { Suspense } from "react";
import type { Metadata } from "next";

import { SeasonClient } from "./SeasonClient";

export const metadata: Metadata = { title: "Season record", description: "One forecast season: its standings and every round." };

export default function SeasonPage() {
  return (
    <Suspense fallback={null}>
      <SeasonClient />
    </Suspense>
  );
}
