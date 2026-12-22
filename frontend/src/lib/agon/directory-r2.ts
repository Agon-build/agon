import { isPaused } from "./agents-layout.ts";
import type { AgentActivity } from "./card-facts.ts";
import { listingSearchMatch, presentListing } from "./catalog.ts";
import { amount, type Tone } from "./explore-r2.ts";
import type { AgonListing } from "./types.ts";

/// Browse all agents (/agents/all). No frame draws it; the groups and rows follow the
/// "Choose an agent" frame (compare 41:1699): scored agents first, then agents with no score yet.

export type DirectorySort = "score" | "price";
/// What reading an agent's service file gave: its body, and whether it is the file that was listed.
export type ServiceFile = { state: "ready" | "changed" | "unread"; body?: unknown };
export type DirectoryRow = { id: string; name: string; line: string | null; note: string; price: string | null; category: string; tone: Tone };
export type DirectoryGroup = { key: "scored" | "fresh" | "all" | "paused"; title: string; rows: DirectoryRow[] };

const CATEGORY_TONE: Record<string, Tone> = { "1": "evidence", "2": "ok", "3": "attention", "4": "evidence", "5": "action", "6": "action", "7": "waiting", "8": "ok", "9": "waiting" };

/// The listing with its service file attached, when the catalog did not already send it.
export function withFile(listing: AgonListing, file: ServiceFile | undefined): AgonListing {
  return listing.manifest.body === undefined && file?.body !== undefined ? { ...listing, manifest: { ...listing.manifest, body: file.body } } : listing;
}

function row(listing: AgonListing, file: ServiceFile | undefined, score: number | null | undefined, activity: AgentActivity | null): DirectoryRow {
  const p = presentListing(listing);
  const named = p.hasIndexedManifest;
  const jobs = activity?.jobsCompleted ?? 0;
  const facts = [
    p.category.label,
    isPaused(listing) ? null : typeof score === "number" ? `${Math.round(score)} out of 100` : null,
    listing.verification.status === "Verified" || isPaused(listing) ? null : "Not verified",
    jobs > 0 ? `${jobs} ${jobs === 1 ? "job" : "jobs"} done` : null,
    file?.state === "changed" ? "Service file changed, can't be hired" : file?.state === "unread" ? "Details unavailable" : null,
  ];
  return {
    id: listing.id,
    name: named ? p.name : `Agent ${listing.agentId}`,
    line: named ? p.description : null,
    note: facts.filter(Boolean).join("  ·  "),
    price: amount(p.amountUSDC),
    category: listing.category,
    tone: isPaused(listing) ? "waiting" : CATEGORY_TONE[listing.category] ?? "waiting",
  };
}

/// Agents in the order they are read: by score or by price inside each group, paused ones last.
/// `scores` is null when scores could not be read; then nobody is called unscored.
export function directoryGroups(listings: readonly AgonListing[], opts: {
  category: string; query: string; sort: DirectorySort;
  scores: Map<string, number | null> | null;
  files?: ReadonlyMap<string, ServiceFile>;
  activity?: Record<string, AgentActivity> | null;
}): DirectoryGroup[] {
  const scoreOf = (l: AgonListing) => (opts.scores ? opts.scores.get(l.agentId) ?? null : undefined);
  const priceOf = (l: AgonListing) => { const n = Number(presentListing(l).amountUSDC ?? NaN); return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY; };
  const found = listings
    .map((l) => withFile(l, opts.files?.get(l.id)))
    .filter((l) => (!opts.category || l.category === opts.category) && listingSearchMatch(l, opts.query).matches);
  // Infinity minus Infinity is not a number, so equal prices are settled first and keep their order.
  const byPrice = (a: AgonListing, b: AgonListing) => { const x = priceOf(a), y = priceOf(b); return x === y ? 0 : x - y; };
  const byScore = (a: AgonListing, b: AgonListing) => (scoreOf(b) ?? -1) - (scoreOf(a) ?? -1);
  found.sort(opts.sort === "price" ? byPrice : byScore);

  const live = found.filter((l) => !isPaused(l));
  const rows = (list: AgonListing[]) => list.map((l) => row(l, opts.files?.get(l.id), scoreOf(l), l.firstParty ? opts.activity?.[l.agentId] ?? null : null));
  const groups: DirectoryGroup[] = opts.scores
    ? [
        { key: "scored", title: "Scored on Agon", rows: rows(live.filter((l) => typeof scoreOf(l) === "number")) },
        { key: "fresh", title: "No score yet", rows: rows(live.filter((l) => typeof scoreOf(l) !== "number")) },
      ]
    : [{ key: "all", title: "Agents", rows: rows(live) }];
  groups.push({ key: "paused", title: "Paused", rows: rows(found.filter(isPaused)) });
  return groups.filter((g) => g.rows.length > 0);
}

/// "12 agents  ·  9 verified  ·  5 scored"; paused ones have their own group. A figure of zero, or one that was not read, is left out.
export function directoryCounts(c: { listed: number; verified: number; scored: number }, scoresRead: boolean): string {
  return [
    `${c.listed} ${c.listed === 1 ? "agent" : "agents"}`,
    c.verified > 0 ? `${c.verified} verified` : null,
    scoresRead && c.scored > 0 ? `${c.scored} scored` : null,
  ].filter(Boolean).join("  ·  ");
}
