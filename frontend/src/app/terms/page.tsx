import type { Metadata } from "next";

import { LegalPage } from "@/components/r2/LegalPage";
import { LEGAL_PAGES } from "@/lib/agon/legal";

const page = LEGAL_PAGES.terms;
export const metadata: Metadata = { title: page.title, description: page.description };

export default function TermsPage() {
  return <LegalPage page={page} path="/terms" />;
}
