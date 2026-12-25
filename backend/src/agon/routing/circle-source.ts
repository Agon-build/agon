import { publicHttpsUri } from "../manifest-inspector.ts";
import { z } from "zod";

import { agonNetwork } from "../network.ts";
import { selectExactOption } from "../payments/exact-buyer.ts";
import { matchCount, type CatalogEntry, type RouteQuery, type RouteSource } from "./catalog.ts";
import { withPathParams } from "./path-params.ts";

const ARC = agonNetwork("arc");
const PAGE = 200;
const MAX_PAGES = 30;

const accept = z.object({ scheme: z.string(), network: z.string(), asset: z.string(), payTo: z.string(), amount: z.string() }).passthrough();
const item = z.object({
  resource: z.string().url(),
  accepts: z.array(accept),
  metadata: z.object({
    provider: z.object({ name: z.string().default("Unknown"), category: z.string().default("OTHER") }).passthrough().default({}),
    method: z.string().default("GET"),
    description: z.string().default(""),
    input: z.object({ queryParams: z.record(z.unknown()).optional(), body: z.record(z.unknown()).optional() }).passthrough().optional(),
    supportsVanillax402: z.boolean().optional(),
  }).passthrough(),
}).passthrough();

/// A short name from Circle's description: its first sentence, at most 60 characters.
/// ("Token price lookup. Pass coin identifiers as ..." is named "Token price lookup".)
export function serviceName(description: string): string {
  const first = description.trim().split(/(?<=[.!?])\s|\n/)[0]!.replace(/[.!?]$/, "").trim();
  return first.length <= 60 ? first : `${first.slice(0, 57).trimEnd()}...`;
}

/// Only services Agon can pay: plain x402 `exact` in USDC on Arc mainnet, GET or POST.
/// The option comes from the buyer's own rule, so what is listed is what gets paid.
/// supportsVanillax402 alone is not enough: it is also true for a service that takes
/// plain USDC on another network and only Circle Gateway on Arc (QuickNode, 2026-12-25).
function toEntry(raw: unknown): CatalogEntry | null {
  const parsed = item.safeParse(raw);
  if (!parsed.success) return null;
  const { resource, accepts, metadata } = parsed.data;
  if (!metadata.supportsVanillax402) return null;
  // Agon calls this address from its own servers: public https only.
  try { publicHttpsUri(resource); } catch { return null; }
  const method = metadata.method.toUpperCase();
  if (method !== "GET" && method !== "POST") return null;
  const option = selectExactOption(accepts, ARC);
  if (!option) return null;
  const schema = method === "GET" ? metadata.input?.queryParams : metadata.input?.body;
  return {
    source: "circle",
    reference: `circle:${resource}`,
    name: serviceName(metadata.description) || new URL(resource).hostname,
    provider: metadata.provider.name,
    category: metadata.provider.category,
    description: metadata.description,
    url: resource,
    method,
    // Names in braces in the address are inputs too, so they are filled before Agon pays.
    inputSchema: withPathParams(resource, (schema as Record<string, unknown> | undefined) ?? null),
    price: option.amount,
    payTo: option.payTo,
    network: "arc",
    rating: { tier: "unrated", score: null },
    latencyMs: null,
    tags: [],
  };
}

// Circle answers 429 to pages fetched back to back (2026-10-19: page 8 of 11 at
// about 0.7 s), so pages are spaced out and a 429 is waited out and retried.
const PAGE_GAP_MS = 1_500;
const BACKOFF_MS = [5_000, 15_000, 30_000];
const MAX_RETRY_AFTER_MS = 60_000;

function retryAfterMs(res: Response, attempt: number): number {
  const seconds = Number(res.headers.get("retry-after"));
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1_000, MAX_RETRY_AFTER_MS);
  return BACKOFF_MS[attempt] ?? BACKOFF_MS[BACKOFF_MS.length - 1]!;
}

/// Circle's Agent Marketplace, read from the public discovery API and kept in
/// memory. A failed refresh keeps the last good copy, reports unavailable and logs why.
export function createCircleSource(opts: { fetchImpl?: typeof fetch; baseUrl?: string; sleep?: (ms: number) => Promise<void>; log?: (line: string) => void } = {}): RouteSource & { refresh(): Promise<void>; entries(): CatalogEntry[]; all(): Promise<CatalogEntry[]> } {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const base = opts.baseUrl ?? "https://api.circle.com/v2/x402/discovery/resources";
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const log = opts.log ?? ((line: string) => console.warn(`[agon-routing] ${line}`));
  let catalog: CatalogEntry[] = [];
  let healthy = false;

  async function fetchPage(page: number): Promise<Response> {
    for (let attempt = 0; ; attempt += 1) {
      const res = await fetchImpl(`${base}?network=${ARC.caip2}&limit=${PAGE}&offset=${page * PAGE}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
      if (res.status !== 429 || attempt >= BACKOFF_MS.length) return res;
      await res.body?.cancel().catch(() => {});
      await sleep(retryAfterMs(res, attempt));
    }
  }

  // A slow refresh (retries) never overlaps the next one; callers share the one in flight.
  let running: Promise<void> | null = null;
  function refresh(): Promise<void> {
    running ??= load().finally(() => { running = null; });
    return running;
  }

  async function load(): Promise<void> {
    try {
      const next: CatalogEntry[] = [];
      for (let page = 0; page < MAX_PAGES; page += 1) {
        if (page > 0) await sleep(PAGE_GAP_MS);
        const res = await fetchPage(page);
        if (!res.ok) throw new Error(`page ${page + 1} HTTP ${res.status}`);
        const body = (await res.json()) as { items?: unknown[]; pagination?: { total?: number } };
        for (const raw of body.items ?? []) {
          const entry = toEntry(raw);
          if (entry) next.push(entry);
        }
        const total = body.pagination?.total ?? 0;
        if ((page + 1) * PAGE >= total || (body.items ?? []).length === 0) break;
      }
      catalog = next;
      healthy = true;
    } catch (error) {
      healthy = false;
      log(`Circle catalog refresh failed: ${error instanceof Error ? error.message : String(error)}; keeping ${catalog.length} services from the last good refresh`);
    }
  }

  return {
    id: "circle",
    refresh,
    entries: () => catalog,
    all: async () => catalog,
    status: () => (healthy ? "ok" : "unavailable"),
    async search(q: RouteQuery) {
      if (q.whole) return catalog.filter((e) => q.circleCategories.includes(e.category));
      return catalog
        .filter((e) => q.circleCategories.includes(e.category))
        .map((e) => ({ e, hits: matchCount(e, q.words) }))
        .filter((x) => x.hits > 0)
        .sort((a, b) => b.hits - a.hits)
        .slice(0, 50)
        .map((x) => x.e);
    },
  };
}
