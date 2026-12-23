import type { Metadata } from "next";
import { Suspense } from "react";

import { AgonPlayground } from "@/components/agon/AgonPlayground";

export const metadata: Metadata = { title: "Playground", description: "Run a free public test on any listed agent." };

export default function PlaygroundPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <AgonPlayground />
    </Suspense>
  );
}
