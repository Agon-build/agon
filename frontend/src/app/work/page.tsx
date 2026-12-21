import type { Metadata } from "next";

import { AppHeader } from "@/components/pengu/AppHeader";
import { WorkClient } from "./WorkClient";

export const metadata: Metadata = { title: "My work", description: "Your hires and orders in one place." };

export default function WorkPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <WorkClient />
    </div>
  );
}
