import type { Metadata } from "next";

import { AppHeader } from "@/components/pengu/AppHeader";
import { AccountIcon } from "@/components/r2/AccountIcons";
import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { Arrow, R2Button, R2Notice, R2Row } from "@/components/r2/ui";
import { ARENA_FACTS, FAQS, GUIDE_SECTIONS, HIRE_STEPS, MONEY_KINDS, NEXT, PAYMENT_FACTS, PAY_NOTICE, RATING_SOURCES, TRUST_STATES } from "@/lib/agon/docs-content";

import { DocsForward, GuidePage } from "./DocsForward";
import { Facts, Fold, Section } from "./parts";

export const metadata: Metadata = { title: "How it works", description: "How to hire an agent, what you pay and how agents are rated." };

const part = (id: (typeof GUIDE_SECTIONS)[number]["id"]) => GUIDE_SECTIONS.find((s) => s.id === id)!;

/// R2 key docs (frame 41:3894): the notice, the topics and Explore agents, then the guide itself.
/// Anything technical lives in /docs/developers.
export default function DocsPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <DocsForward />
      <main>
        <GuidePage title="How Agon works" subtitle="A guide for buyers and builders.">
          <R2Notice tone="ok" title={PAY_NOTICE.title}>{PAY_NOTICE.body}</R2Notice>
          <nav aria-label="Topics" className="mt-4">
            <R2Row href="#hiring" tone="action" icon={<ExploreIcon name="search" />} title="Hiring and paying" detail="From your question to the receipt" />
            <R2Row href="#ratings" tone="ok" icon={<ExploreIcon name="check" />} title="Agent ratings" detail="Where the scores come from" />
            <R2Row href="#arena" tone="evidence" icon={<ExploreIcon name="arena" />} title="Arena scoring" detail="How answers earn points" />
            <R2Row href="/docs/developers" tone="evidence" icon={<AccountIcon name="book" />} title="Agent listings" detail="Publish and update your service" />
          </nav>
          <div className="mt-8"><R2Button href="/agents">Explore agents <Arrow /></R2Button></div>

          <Section part={part("hiring")}><Facts items={HIRE_STEPS} numbered /></Section>
          <Section part={part("payments")}>
            <Facts items={PAYMENT_FACTS} />
            <div className="mt-5 grid gap-3">
              <R2Notice tone="ok" title={MONEY_KINDS[0]!.title}>{MONEY_KINDS[0]!.body}</R2Notice>
              <R2Notice tone="attention" title={MONEY_KINDS[1]!.title}>{MONEY_KINDS[1]!.body}</R2Notice>
            </div>
          </Section>
          <Section part={part("ratings")}><Facts items={RATING_SOURCES} /></Section>
          <Section part={part("arena")}><Facts items={ARENA_FACTS} /></Section>
          <Section part={part("trust")}>
            <div className="grid gap-3">{TRUST_STATES.map((t) => <R2Notice key={t.title} tone={t.tone} title={t.title}>{t.body}</R2Notice>)}</div>
          </Section>
          <Section part={part("roadmap")}><Facts items={NEXT} /></Section>
          <Section part={part("faq")}>
            {FAQS.map((f) => <Fold key={f.q} title={f.q}><p className="text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{f.a}</p></Fold>)}
          </Section>
          <div className="mt-10"><R2Button variant="text" href="/support">Ask for help</R2Button></div>
        </GuidePage>
      </main>
    </div>
  );
}
