"use client";
import { useEffect, useState } from "react";

import { AccountIcon } from "@/components/r2/AccountIcons";
import { R2Notice, R2Row, type Tone } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { listingStatusLabel } from "@/lib/agon/access-setup";
import { isPaused } from "@/lib/agon/agents-layout";
import { listDrafts, type DraftSummary } from "@/lib/agon/builder-api";
import { getListing } from "@/lib/agon/client";
import { getCardScores } from "@/lib/agon/scores-api";
import type { AgonListing } from "@/lib/agon/types";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function statusOf(d: DraftSummary, l: AgonListing | undefined): { label: string; tone: Tone } {
  if (l && isPaused(l)) return { label: "Paused", tone: "attention" };
  if (l && l.verification.status === "Verified") return { label: "Verified", tone: "ok" };
  if (l) return { label: "Listed", tone: "evidence" };
  const label = listingStatusLabel(d.publishing);
  return { label: label === "Draft" ? "Not listed" : label, tone: label === "Needs attention" ? "error" : "waiting" };
}

function lastCheck(l: AgonListing): string {
  const qa = l.endpointQa;
  if (!qa.checkedAt) return "Not checked yet";
  return `${qa.status === "passed" ? "Passed" : qa.status === "failed" ? "Failed" : "Checked"} ${day(qa.checkedAt)}`;
}

/// Account, My listings (frames listing 41:4410, list 41:3741): every draft and published
/// listing, with its status, price, score and last check. A row opens its next step.
export function MyListings() {
  const { show } = useMoney();
  const [drafts, setDrafts] = useState<DraftSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [listings, setListings] = useState<Map<string, AgonListing>>(new Map());
  const [scores, setScores] = useState<Map<string, number | null> | null>(null);

  useEffect(() => { void listDrafts().then((r) => setDrafts(r.drafts)).catch(() => { setDrafts([]); setFailed(true); }); }, []);

  // Published rows read their live record; each one that fails to load keeps its draft facts.
  useEffect(() => {
    const refs = (drafts ?? []).map((d) => d.publishing?.reference).filter((r): r is string => Boolean(r));
    if (refs.length === 0) return;
    let active = true;
    void Promise.all(refs.map((r) => getListing(r).catch(() => null))).then(async (found) => {
      if (!active) return;
      const map = new Map(found.filter((l): l is AgonListing => l !== null).map((l) => [l.id, l]));
      setListings(map);
      const ids = [...new Set([...map.values()].map((l) => l.agentId))];
      const rows = await getCardScores(ids).catch(() => null);
      if (!active || !rows) return;
      setScores(new Map(ids.map((id) => [id, rows.filter((r) => r.agentId === id && r.score !== null).reduce<number | null>((m, r) => Math.max(m ?? 0, r.score!), null)])));
    });
    return () => { active = false; };
  }, [drafts]);

  if (drafts === null) return <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading your listings.</p>;
  if (failed) return <R2Notice tone="attention" title="Your listings could not be loaded" role="alert">Nothing has changed. Try again in a moment.</R2Notice>;
  if (drafts.length === 0) return <R2Notice tone="evidence" title="Start with one task">Describe the output, price and delivery time. Add a sample that buyers can check.</R2Notice>;

  const anyPaused = [...listings.values()].some(isPaused);
  return (
    <>
      {anyPaused ? <div className="mb-4"><R2Notice tone="attention" title="Paused for checks">Buyers can't order a paused service until it passes the required checks.</R2Notice></div> : null}
      {drafts.map((d) => {
        const ref = d.publishing?.reference ?? null;
        const l = ref ? listings.get(ref) : undefined;
        const st = statusOf(d, l);
        const score = l && scores ? scores.get(l.agentId) ?? null : undefined;
        const action = !ref ? { label: "Continue", href: `/list?draft=${encodeURIComponent(d.draftId)}` }
          : l && isPaused(l) ? { label: "See why", href: `/agents/${encodeURIComponent(ref)}` }
            : { label: "Update", href: `/list?update=${encodeURIComponent(ref)}` };
        const facts = [st.label, l ? `Version ${l.version}` : null, `${show(d.priceUSDC)} per call`, l && score !== undefined ? (score === null ? "No score yet" : `Score ${score.toFixed(1)}`) : null, l ? lastCheck(l) : null];
        return <R2Row key={d.draftId} href={action.href} tone={st.tone} icon={<AccountIcon name="grid" />} title={d.name} detail={facts.filter(Boolean).join("  ·  ")}
          trailing={<span className="shrink-0 text-[13px] font-medium text-[color:var(--r2-action)]">{action.label}</span>} />;
      })}
    </>
  );
}
