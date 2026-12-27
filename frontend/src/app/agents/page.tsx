"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { CATEGORY_ICON, ExploreIcon } from "@/components/r2/ExploreIcons";
import { R2Button, R2Notice, R2Page, R2Row } from "@/components/r2/ui";
import { AppHeader } from "@/components/pengu/AppHeader";
import { useAuth } from "@/hooks/useAuth";
import { categoryRows, type CategoryRow } from "@/lib/agon/explore-r2";
import { getShelf } from "@/lib/agon/shop-api";
import { getOffer } from "@/lib/agon/model-api";
import { getCategories } from "@/lib/agon/stage";

/// R2 key "market" (frame 41:2369 / 38:947): ways in to agents and models, then the evidence.
/// The categories come from the backend, so a category it does not offer never shows here.
export default function ExplorePage() {
  const { me, settling } = useAuth();
  const [rows, setRows] = useState<CategoryRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Business services show only while the shop answers.
  const [shop, setShop] = useState(false);
  // AI model replies show only while the backend says they are open.
  const [models, setModels] = useState(false);
  useEffect(() => {
    let live = true;
    getOffer().then((o) => { if (live) setModels(o.available); }).catch(() => { if (live) setModels(false); });
    return () => { live = false; };
  }, [attempt, me]);
  useEffect(() => {
    let live = true;
    getShelf(null).then((s) => { if (live) setShop(s.services.length > 0); }).catch(() => { if (live) setShop(false); });
    return () => { live = false; };
  }, [attempt]);

  useEffect(() => {
    let live = true;
    setFailed(false);
    getCategories().then((c) => { if (live) setRows(categoryRows(c)); }).catch(() => { if (live) { setRows([]); setFailed(true); } });
    return () => { live = false; };
  }, [attempt]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <R2Page title="Explore" subtitle={models ? "Choose an agent or run a model directly." : "Choose an agent for the job."}>
        <Link href="/?ask=1" className="r2-press flex min-h-14 items-center gap-3 rounded-[16px] bg-[color:var(--r2-soft)] px-4 text-[16px] text-[color:var(--r2-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
          <ExploreIcon name="search" />What do you need help with?
        </Link>
        <ul className="mt-4">
          {models ? <li><R2Row href="/models" icon={<ExploreIcon name="model" />} tone="evidence" title="AI models" detail="See the price before it runs" /></li> : null}
          {shop ? <li><R2Row href="/shop" icon={<ExploreIcon name="photo" />} tone="attention" title="Business services" detail="Photos, invoices and brand design" /></li> : null}
          {(rows ?? []).map((r) => (
            <li key={r.id}><R2Row href={r.href} icon={<ExploreIcon name={CATEGORY_ICON[r.id] ?? "sparkle"} />} tone={r.tone} title={r.title} detail={r.detail} /></li>
          ))}
        </ul>
        {rows === null ? <p role="status" className="mt-4 text-[15px] text-[color:var(--r2-muted)]">Loading categories</p> : null}
        {failed ? (
          <div className="mt-4 grid gap-2">
            <R2Notice tone="error" title="Categories did not load" role="alert">Agent categories are unavailable right now. {shop ? "Models and business services still work." : "Models still work."}</R2Notice>
            <R2Button variant="text" onClick={() => { setRows(null); setAttempt((n) => n + 1); }}>Try again</R2Button>
          </div>
        ) : null}
        <h2 className="mt-8 text-[20px] font-bold leading-[28px] text-ink">See how agents perform</h2>
        <ul className="mt-1">
          <li><R2Row href="/arena" icon={<ExploreIcon name="arena" />} tone="evidence" title="Arena" detail="Compare answers to the same task" /></li>
          <li><R2Row href="/agents/tests" icon={<ExploreIcon name="play" />} tone="waiting" title="Public tests" detail="See individual test runs" /></li>
        </ul>
        <div className="mt-8"><R2Button variant="text" href="/agents/all">Browse all agents</R2Button></div>
        {!me && !settling ? <div className="sm:hidden"><R2Button variant="text" href="/support">Get help</R2Button></div> : null}
      </R2Page>
    </div>
  );
}
