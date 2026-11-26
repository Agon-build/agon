import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { IntroGate } from "@/components/agon/IntroGate";
import { HireClient } from "@/components/stage/HireClient";
import { shopIsFrontDoor } from "@/lib/agon/shop-home";

export const metadata: Metadata = { title: "Hire an agent", description: "Describe what you need. Agon routes you to the best agent or service and pays it in USDC on Arc." };

export default function Home() {
  // The shop becomes the front door only when NEXT_PUBLIC_AGON_SHOP_HOME=on (set once its backend is on).
  if (shopIsFrontDoor(process.env.NEXT_PUBLIC_AGON_SHOP_HOME)) redirect("/shop");
  return (
    <Suspense fallback={null}>
      <IntroGate>
        <HireClient />
      </IntroGate>
    </Suspense>
  );
}
