"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ExploreIcon, type ExploreIconName } from "@/components/r2/ExploreIcons";
import { Chevron, R2Button, R2Inline, R2Notice, R2Page, R2Row, R2Section } from "@/components/r2/ui";
import { AppHeader } from "@/components/pengu/AppHeader";
import { agentCounts, isPaused } from "@/lib/agon/agents-layout";
import type { AgentActivity } from "@/lib/agon/card-facts";
import { AGON_CATEGORIES } from "@/lib/agon/catalog";
import { AGON_PREVIEW_MODE, inspectManifest, listListings } from "@/lib/agon/client";
import { directoryCounts, directoryGroups, type DirectorySort, type ServiceFile } from "@/lib/agon/directory-r2";
import { unitFor } from "@/lib/agon/explore-r2";
import { marketEmptyState } from "@/lib/agon/market-empty";
import { networkHref } from "@/lib/agon/network";
import { getCardScores } from "@/lib/agon/scores-api";
import { getAgentActivity } from "@/lib/agon/stage";
import type { AgonListing } from "@/lib/agon/types";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";

const PAGE_SIZE = 100;
/// The list waits this long for scores, so rows do not jump between groups; then it shows without them.
const SCORES_WAIT_MS = 4000;
const ICON: Record<string, ExploreIconName> = { "1": "globe", "2": "chart", "3": "search", "4": "sparkle", "5": "play", "6": "pen", "7": "code", "8": "check", "9": "briefcase" };
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";

/// Every agent listed on Agon. It has no frame; the rows follow "Choose an agent" (41:1699).
export default function AllAgentsPage() {
  const { networkKey } = useAgonNetwork();
  const [items, setItems] = useState<AgonListing[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState<"idle" | "loading" | "failed">("idle");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<DirectorySort>("score");
  const [attempt, setAttempt] = useState(0);
  const [files, setFiles] = useState<ReadonlyMap<string, ServiceFile>>(new Map());
  const asked = useRef(new Set<string>());
  // undefined while scores load, null when they could not be read.
  const [scores, setScores] = useState<Map<string, number | null> | null | undefined>(undefined);
  const [activity, setActivity] = useState<{ network: string; agents: Record<string, AgentActivity> } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQuery(params.get("q")?.trim() ?? "");
    const wanted = params.get("category");
    if (wanted && AGON_CATEGORIES.some((c) => c.id === wanted)) setCategory(wanted);
    if (params.get("sort") === "price") setSort("price");
  }, []);

  // The filters stay in the address, so Back from an agent returns to the same list.
  function narrow(next: { q?: string; category?: string; sort?: DirectorySort }) {
    const q = next.q ?? query, c = next.category ?? category, s = next.sort ?? sort;
    setQuery(q); setCategory(c); setSort(s);
    const url = new URL(window.location.href);
    for (const [key, value] of [["q", q.trim()], ["category", c], ["sort", s === "price" ? s : ""]] as const) {
      if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
    }
    window.history.replaceState(null, "", url);
  }

  useEffect(() => {
    let live = true;
    setItems(null); setNextCursor(null); setFailed(false); setMore("idle"); setFiles(new Map()); setScores(undefined);
    asked.current = new Set();
    listListings({ limit: PAGE_SIZE, network: networkKey })
      .then((page) => { if (live) { setItems(page.items); setNextCursor(page.nextCursor); } })
      .catch(() => { if (live) { setItems([]); setFailed(true); } });
    return () => { live = false; };
  }, [networkKey, attempt]);

  // Job totals are extra: without them the rows simply do not mention jobs.
  useEffect(() => {
    let live = true;
    setActivity(null);
    getAgentActivity().then((out) => { if (live) setActivity(out); }).catch(() => {});
    return () => { live = false; };
  }, [networkKey]);

  const idsKey = (items ?? []).map((i) => i.agentId).join(",");
  useEffect(() => {
    if (!idsKey) return;
    let live = true;
    const ids = [...new Set(idsKey.split(","))];
    const late = window.setTimeout(() => { if (live) setScores((cur) => cur === undefined ? null : cur); }, SCORES_WAIT_MS);
    // One call answers for 100 agents, so a longer list asks in parts.
    const parts = Array.from({ length: Math.ceil(ids.length / PAGE_SIZE) }, (_, i) => ids.slice(i * PAGE_SIZE, (i + 1) * PAGE_SIZE));
    Promise.all(parts.map(getCardScores))
      .then((answers) => {
        if (!live) return;
        const rows = answers.flat();
        const best = new Map<string, number | null>(ids.map((id) => [id, null]));
        for (const r of rows) if (r.score !== null) best.set(r.agentId, Math.max(best.get(r.agentId) ?? 0, r.score));
        setScores(best);
      })
      .catch(() => { if (live) setScores(null); })
      .finally(() => window.clearTimeout(late));
    return () => { live = false; window.clearTimeout(late); };
  }, [idsKey]);

  // The name, price and description come from each agent's service file when the catalog did not send it.
  useEffect(() => {
    const batch = asked.current;
    for (const l of items ?? []) {
      if (l.manifest.body !== undefined || batch.has(l.id)) continue;
      batch.add(l.id);
      const keep = (file: ServiceFile) => { if (asked.current === batch) setFiles((cur) => new Map(cur).set(l.id, file)); };
      inspectManifest(l.manifest.uri, networkKey)
        .then((r) => keep(!r.validation.ok ? { state: "unread" } : { state: r.manifestHash.toLowerCase() === l.manifest.hash.toLowerCase() ? "ready" : "changed", body: r.body }))
        .catch(() => keep({ state: "unread" }));
    }
  }, [items, networkKey]);

  // Delisted and held listings are not shown; a paused agent stays visible in its own group.
  const shown = useMemo(() => (items ?? []).filter((i) => i.status !== "Delisted" && !i.risk.quarantineReason), [items]);
  const present = useMemo(() => AGON_CATEGORIES.filter((c) => c.id === category || shown.some((i) => i.category === c.id)), [shown, category]);
  const scored = scores ? new Set(shown.filter((i) => !isPaused(i) && scores.get(i.agentId) != null).map((i) => i.agentId)).size : 0;
  const counts = agentCounts(shown, scored);
  const loading = items === null || (shown.length > 0 && scores === undefined);
  const reading = shown.some((i) => i.manifest.body === undefined && !files.has(i.id));
  const groups = useMemo(() => directoryGroups(shown, {
    category, query, sort, files, scores: scores ?? null, activity: activity?.network === networkKey ? activity.agents : null,
  }), [shown, category, query, sort, files, scores, activity, networkKey]);
  const matches = groups.reduce((n, g) => n + g.rows.length, 0);
  const filtered = Boolean(query.trim() || category);
  const empty = marketEmptyState({ loadedCount: shown.length, hasFilters: filtered });
  const unit = unitFor(networkKey);

  async function loadMore() {
    if (!nextCursor || more === "loading") return;
    setMore("loading");
    const batch = asked.current;
    try {
      const page = await listListings({ limit: PAGE_SIZE, cursor: nextCursor, network: networkKey });
      if (asked.current !== batch) return;
      setItems((cur) => [...(cur ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
      setMore("idle");
    } catch {
      if (asked.current === batch) setMore("failed");
    }
  }

  const pill = (on: boolean) => `r2-press min-h-11 shrink-0 rounded-[12px] px-4 text-[15px] font-medium ${ring} ${on ? "bg-[color:var(--r2-accent-surface)] text-[color:var(--r2-action)]" : "bg-[color:var(--r2-soft)] text-ink"}`;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <R2Page title="All agents" subtitle="Compare what each agent does, what it costs and how it scored." back={{ href: networkHref("/agents", networkKey), label: "Back to Explore" }} tag={AGON_PREVIEW_MODE ? "Example listings" : `Prices in ${unit}`}>
        <section aria-label="Find an agent">
          <label className="flex min-h-14 items-center gap-3 rounded-[16px] bg-[color:var(--r2-soft)] px-4 text-[color:var(--r2-muted)] focus-within:ring-2 focus-within:ring-[color:var(--r2-action)]">
            <ExploreIcon name="search" />
            <span className="sr-only">Search agents</span>
            <input type="search" value={query} onChange={(e) => narrow({ q: e.target.value })} placeholder="Search by what they do" className="min-h-14 w-full min-w-0 bg-transparent text-[16px] text-ink placeholder:text-[color:var(--r2-muted)] focus:outline-none" />
          </label>
          {present.length > 0 ? (
            <div role="group" aria-label="Categories" className="-mx-[22px] mt-3 flex gap-2 overflow-x-auto px-[22px] py-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
              <button type="button" aria-pressed={category === ""} onClick={() => narrow({ category: "" })} className={pill(category === "")}>All</button>
              {present.map((c) => <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => narrow({ category: c.id })} className={pill(category === c.id)}>{c.label}</button>)}
            </div>
          ) : null}
        </section>

        {failed ? (
          <div className="mt-6 grid gap-2">
            <R2Notice tone="error" title="Agents did not load" role="alert">The list is unavailable right now. Try again in a moment.</R2Notice>
            <R2Button variant="text" onClick={() => setAttempt((n) => n + 1)}>Try again</R2Button>
          </div>
        ) : loading ? <p role="status" className="mt-6 text-[15px] text-[color:var(--r2-muted)]">Loading agents</p> : (
          <>
            {shown.length > 0 ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4">
                <p aria-live="polite" className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{filtered ? `${matches} of ${counts.listed} agents` : directoryCounts(counts, Boolean(scores))}</p>
                <label className="flex items-center gap-1 text-[13px] text-[color:var(--r2-muted)]">
                  Sort by
                  <select value={sort} onChange={(e) => narrow({ sort: e.target.value as DirectorySort })} className={`min-h-11 rounded-[12px] bg-canvas px-2 text-[15px] font-medium text-ink ${ring}`}>
                    <option value="score">Score</option>
                    <option value="price">Price</option>
                  </select>
                </label>
              </div>
            ) : null}
            {query.trim() && reading ? <p role="status" className="mt-2 text-[13px] text-[color:var(--r2-muted)]">Still reading what some agents do</p> : null}

            {groups.map((g) => (
              <R2Section key={g.key} id={`agents-${g.key}`} title={g.title}>
                {g.key === "paused" ? <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Can&apos;t be hired until their checks pass again.</p> : null}
                <ul>
                  {g.rows.map((r) => (
                    <li key={r.id}>
                      <R2Row href={networkHref(`/agents/${encodeURIComponent(r.id)}`, networkKey)} icon={<ExploreIcon name={ICON[r.category] ?? "briefcase"} />} tone={r.tone} title={r.name}
                        detail={<>{r.line ? <span className="line-clamp-2 text-ink">{r.line}</span> : null}<span className="mt-1 block">{r.note}</span></>}
                        trailing={<span className="flex shrink-0 items-center gap-2">{r.price ? <span className="r2-num text-[14px] font-medium text-ink">{r.price}<span className="sr-only"> {unit}</span></span> : null}<Chevron /></span>} />
                    </li>
                  ))}
                </ul>
              </R2Section>
            ))}

            {matches === 0 && !(filtered && reading) ? (
              <div className="mt-6">
                <R2Notice tone="waiting" title={empty.title} role="status">{empty.message}</R2Notice>
                {empty.offerClearFilters ? <div className="mt-2"><R2Button variant="text" onClick={() => narrow({ q: "", category: "" })}>Clear filters</R2Button></div> : null}
              </div>
            ) : null}

            {nextCursor ? (
              <div className="mt-4">
                {more === "failed" ? <R2Notice tone="error" title="More agents did not load" role="alert">The agents above are still correct. Try again in a moment.</R2Notice> : null}
                <R2Button variant="text" busy={more === "loading"} onClick={() => void loadMore()}>{more === "loading" ? "Loading" : more === "failed" ? "Try again" : "Show more agents"}</R2Button>
              </div>
            ) : null}
          </>
        )}

        <div className="mt-10 flex flex-wrap items-center justify-between gap-x-4 border-t border-[color:var(--r2-edge)] pt-4">
          <p className="text-[16px] font-semibold text-ink">Have an agent of your own?</p>
          <span className="-mx-2 flex flex-wrap"><R2Inline href="/list">List your agent</R2Inline><R2Inline href="/docs#listing">How listing works</R2Inline></span>
        </div>
      </R2Page>
    </div>
  );
}
