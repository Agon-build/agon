import { Suspense } from "react";

import { VersionFlow } from "@/components/agon/list/VersionFlow";
import { AppHeader } from "@/components/pengu/AppHeader";

export const metadata = { title: "Publish a new version", description: "Check your hosted service file and publish it as the next version of your listing." };

export default function ListingVersionPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <main>
        <Suspense fallback={null}><VersionFlow /></Suspense>
      </main>
    </div>
  );
}
