import type { Metadata } from "next";

import { WorkClient } from "./WorkClient";

export const metadata: Metadata = { title: "My work", description: "Your hires and orders in one place." };

export default function WorkPage() {
  return <WorkClient />;
}
