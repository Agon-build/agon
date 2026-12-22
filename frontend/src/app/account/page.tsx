import { Suspense } from "react";
import type { Metadata } from "next";

import { AccountClient } from "./AccountClient";

export const metadata: Metadata = { title: "Account", description: "Your balance and limits, deliveries, listings and connected apps." };

export default function AccountPage() {
  return (
    <Suspense fallback={null}>
      <AccountClient />
    </Suspense>
  );
}
