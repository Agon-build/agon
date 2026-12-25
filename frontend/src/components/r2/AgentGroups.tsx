"use client";
import { ExploreIcon, LISTING_ICON } from "@/components/r2/ExploreIcons";
import { Chevron, R2Row, R2Section } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import type { DirectoryGroup } from "@/lib/agon/directory-r2";
import { unitFor } from "@/lib/agon/explore-r2";
import { networkHref, type AgonNetworkKey } from "@/lib/agon/network";

/// Agents in their groups, one row each. Shared by All agents and a seller's page.
export function AgentGroups({ groups, networkKey }: { groups: DirectoryGroup[]; networkKey: AgonNetworkKey }) {
  const unit = unitFor(networkKey);
  const { show } = useMoney();
  return (
    <>
      {groups.map((g) => (
        <R2Section key={g.key} id={`agents-${g.key}`} title={g.title}>
          {g.key === "paused" ? <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Can&apos;t be hired until their checks pass again.</p> : null}
          <ul>
            {g.rows.map((r) => (
              <li key={r.id}>
                <R2Row href={networkHref(`/agents/${encodeURIComponent(r.id)}`, networkKey)} icon={<ExploreIcon name={LISTING_ICON[r.category] ?? "briefcase"} />} tone={r.tone} title={r.name}
                  detail={<>{r.line ? <span className="line-clamp-2 text-ink">{r.line}</span> : null}<span className="mt-1 block">{r.note}</span></>}
                  trailing={<span className="flex shrink-0 items-center gap-2">{r.price ? <span className="r2-num text-[14px] font-medium text-ink">{show(r.price)}<span className="sr-only"> {unit}</span></span> : null}<Chevron /></span>} />
              </li>
            ))}
          </ul>
        </R2Section>
      ))}
    </>
  );
}
