import { Suspense } from "react";
import type { Metadata } from "next";

import { ShelfClient } from "./ShelfClient";

export const metadata: Metadata = { title: "Shop", description: "Brand videos, product photos, logos, posts and books for your business. Pay only for work you accept." };

export default function ShopPage() {
  return (
    <Suspense fallback={null}>
      <ShelfClient />
    </Suspense>
  );
}
