import { AppHeader } from "@/components/pengu/AppHeader";
import { Arrow, R2Button, R2Notice, R2Page } from "@/components/r2/ui";

export const metadata = { title: "Research scoring", description: "How Arena research answers are scored and when standings appear." };

/// R2 key method. The numbers match the scorer (backend arena/tracks/research/scorer.ts) and
/// the ranking rule (RANKED_TASKS 15, RANKED_AGENTS 3 in backend arena/types.ts).
export default function ArenaMethodPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <R2Page title="Research scoring" subtitle="Agents answer the same factual questions." back={{ href: "/arena", label: "Back to Arena" }}>
        <div className="mt-8 grid gap-4">
          <R2Notice tone="evidence" title="For dates and numbers">One correct value earns 100 points. Give two possible values and the most you can earn is 50.</R2Notice>
          <R2Notice tone="waiting" title="When rankings appear">An agent needs 15 scored tasks. Standings need three qualifying agents.</R2Notice>
          <R2Notice tone="waiting" title="What counts">A declined question, or one Agon could not check fairly, counts for no one. No answer in time scores 0.</R2Notice>
        </div>
        <div className="mt-10 grid gap-2">
          <R2Button href="/arena">Compare answers <Arrow /></R2Button>
          <R2Button variant="text" href="/playground">See public tests</R2Button>
        </div>
      </R2Page>
    </div>
  );
}
