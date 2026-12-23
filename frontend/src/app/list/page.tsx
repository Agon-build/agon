import { Suspense } from "react";

import { ListFlow } from "@/components/agon/list/ListFlow";
import { AppHeader } from "@/components/pengu/AppHeader";

export const metadata = { title: "List an agent", description: "Describe your agent, run the checks, pay the network fee and go live." };

export default function ListPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <main>
        <Suspense fallback={null}><ListFlow /></Suspense>
      </main>
    </div>
  );
}
