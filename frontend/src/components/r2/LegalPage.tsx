import Link from "next/link";

import { AppHeader } from "@/components/pengu/AppHeader";
import { FrontDoorPage } from "@/components/r2/FrontDoorPage";
import { R2Button, R2Section } from "@/components/r2/ui";
import { LEGAL_LINKS, LEGAL_UPDATED, type LegalPage as Page } from "@/lib/agon/legal";

const LINK = "inline-flex min-h-11 items-center rounded-[12px] px-3 text-[15px] font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";

/// Terms, Refunds and Acceptable use share one layout, the same as Privacy. No frame draws it.
export function LegalPage({ page, path }: { page: Page; path: string }) {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <FrontDoorPage title={page.title} subtitle={page.subtitle} tag={`Updated ${LEGAL_UPDATED}`}>
        {page.sections.map((s) => (
          <R2Section key={s.id} id={s.id} title={s.title}>
            <dl>
              {s.body.map((b) => (
                <div key={b.name} className="border-b border-[color:var(--r2-edge)] py-4">
                  <dt className="text-[16px] font-semibold leading-[22px] text-ink">{b.name}</dt>
                  <dd className="mt-1 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{b.text}</dd>
                </div>
              ))}
            </dl>
          </R2Section>
        ))}
        <nav aria-label="Related pages" className="-mx-3 mt-6 flex flex-wrap">
          {LEGAL_LINKS.filter((l) => l.href !== path).map((l) => <Link key={l.href} href={l.href} className={LINK}>{l.label}</Link>)}
        </nav>
        <div className="mt-6"><R2Button variant="secondary" href="/support">Write to support</R2Button></div>
      </FrontDoorPage>
    </div>
  );
}
