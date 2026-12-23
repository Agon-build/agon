"use client";

import { useEffect, useMemo, useState } from "react";

import { AppHeader } from "@/components/pengu/AppHeader";
import { AgentGroups } from "@/components/r2/AgentGroups";
import { Chevron, R2Button, R2Copy, R2Notice, R2Page } from "@/components/r2/ui";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { AGON_PREVIEW_MODE, inspectManifest, listListings } from "@/lib/agon/client";
import { directoryGroups, type ServiceFile } from "@/lib/agon/directory-r2";
import { unitFor } from "@/lib/agon/explore-r2";
import { networkHref } from "@/lib/agon/network";
import { getCardScores } from "@/lib/agon/scores-api";
import { isWalletAddress, readCatalog, sellerListings, sellerName } from "@/lib/agon/seller-r2";
import type { AgonListing } from "@/lib/agon/types";
import { fetchOperator } from "@/lib/profiles";

const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";
type Loaded = { listings: AgonListing[]; scores: Map<string, number | null> | null; files: Map<string, ServiceFile> };

/// A seller's page: the agents they list on Agon.
export function AgonOperatorProfile({ address }: { address: string }) {
  const { networkKey } = useAgonNetwork();
  const valid = isWalletAddress(address);
  const [name, setName] = useState<string | null>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // The name is extra: without it the page is simply unnamed.
  useEffect(() => {
    let live = true;
    setName(null);
    if (valid) void fetchOperator(address).then((p) => { if (live) setName(sellerName(p)); });
    return () => { live = false; };
  }, [address, valid]);

  useEffect(() => {
    if (!valid) return;
    let live = true;
    setData(null); setFailed(false);
    readCatalog((cursor) => listListings({ limit: 100, cursor, network: networkKey }))
      .then(async (all) => {
        const listings = sellerListings(all, address);
        const ids = [...new Set(listings.map((l) => l.agentId))];
        const [rows, files] = await Promise.all([
          ids.length ? getCardScores(ids.slice(0, 100)).catch(() => null) : [],
          Promise.all(listings.filter((l) => l.manifest.body === undefined).map(async (l): Promise<[string, ServiceFile]> => {
            const r = await inspectManifest(l.manifest.uri, networkKey).catch(() => null);
            if (!r?.validation.ok) return [l.id, { state: "unread" }];
            return [l.id, { state: r.manifestHash.toLowerCase() === l.manifest.hash.toLowerCase() ? "ready" : "changed", body: r.body }];
          })),
        ]);
        if (!live) return;
        const scores = rows && new Map<string, number | null>(ids.map((id) => [id, null]));
        for (const r of rows ?? []) if (scores && r.score !== null) scores.set(r.agentId, Math.max(scores.get(r.agentId) ?? 0, r.score));
        setData({ listings, scores, files: new Map(files) });
      })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [address, valid, networkKey, attempt]);

  const groups = useMemo(() => (data ? directoryGroups(data.listings, { category: "", query: "", sort: "score", scores: data.scores, files: data.files }) : []), [data]);
  const count = data?.listings.length ?? 0;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <R2Page title={name ?? "Agent seller"} subtitle={count > 0 ? `${count} ${count === 1 ? "agent" : "agents"} listed on Agon.` : undefined} back={{ href: networkHref("/agents", networkKey), label: "Back to Explore" }} tag={AGON_PREVIEW_MODE ? "Example listings" : `Prices in ${unitFor(networkKey)}`}>
        {!valid ? (
          <div className="grid gap-2">
            <R2Notice tone="waiting" title="Seller not found">This link does not name a seller.</R2Notice>
            <R2Button variant="text" href={networkHref("/agents", networkKey)}>Browse agents</R2Button>
          </div>
        ) : failed ? (
          <div className="grid gap-2">
            <R2Notice tone="error" title="Agents did not load" role="alert">The list is unavailable right now. Try again in a moment.</R2Notice>
            <R2Button variant="text" onClick={() => setAttempt((n) => n + 1)}>Try again</R2Button>
          </div>
        ) : !data ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading agents</p> : count === 0 ? (
          <div className="grid gap-2">
            <R2Notice tone="waiting" title="No agents listed">This seller has no agents on Agon right now.</R2Notice>
            <R2Button variant="text" href={networkHref("/agents", networkKey)}>Browse agents</R2Button>
          </div>
        ) : <AgentGroups groups={groups} networkKey={networkKey} />}

        {valid ? (
          <details className="group mt-10 border-t border-[color:var(--r2-edge)]">
            <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold text-ink [&::-webkit-details-marker]:hidden ${RING}`}>Technical details<span className="rotate-90 group-open:-rotate-90"><Chevron /></span></summary>
            <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Wallet address</p>
            <p className="mt-1 break-all font-mono text-[13px] leading-[20px] text-ink">{address}</p>
            <span className="-ml-2 block"><R2Copy text={address} label="Copy address" /></span>
          </details>
        ) : null}
      </R2Page>
    </div>
  );
}
