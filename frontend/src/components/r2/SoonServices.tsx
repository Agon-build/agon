import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { R2Row, R2Section } from "@/components/r2/ui";
import { LANDING } from "@/lib/agon/landing";
import { soonFor } from "@/lib/agon/soon";

/// Shown only where someone looks for a service that is not open yet. There is nothing to press or pay.
export function SoonServices({ text, how }: { text: string; how: "search" | "request" }) {
  const services = soonFor(text, how);
  if (services.length === 0) return null;
  return (
    <div className="mt-6" role="status">
      <R2Section id="soon-heading" title={LANDING.soon.title}>
        <ul>
          {services.map((s) => <li key={s.title}><R2Row icon={<ExploreIcon name={s.icon} />} tone="evidence" title={s.title} detail={s.body} /></li>)}
        </ul>
      </R2Section>
    </div>
  );
}
