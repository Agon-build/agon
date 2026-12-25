/// What Agon keeps out of sight while the product leads with everyday agents.
/// One switch, AGON_HIDE_POLYMARKET=on, hides every Polymarket agent and the
/// Prediction markets category everywhere agents are listed, chosen or sold:
/// listings, the public directory, Hire, MCP and Telegram. Past results,
/// receipts and ratings stay readable. Turning the switch off restores them.

import type { HireCategoryId } from "./routing/categories.ts";

export type Visibility = {
  /** True when Polymarket agents are hidden. */
  polymarketHidden: boolean;
  /** Hire categories that are not offered. */
  hiddenCategories: ReadonlySet<HireCategoryId>;
  /** True for the call address of an agent that is hidden. */
  hidesEndpoint(endpoint: string): boolean;
  /** True for an Agon agent key (as in AGON_FIRST_PARTY_AGENTS) that is hidden. */
  hidesKey(key: string): boolean;
  /** True for an outside service that is hidden, read from its name and description. */
  hidesOutside(entry: { name: string; description: string }): boolean;
};

/// Agon's own Polymarket agents, by the path of their call address and by their key.
/// The Lead and the four house forecasters forecast Polymarket markets; Pitch, Scout,
/// Rules Check and Resolution Watch read them; Archive answers from Polymarket's records.
export const POLYMARKET_AGENTS: readonly { key: string; path: RegExp }[] = [
  { key: "lead", path: /^\/agon\/agents\/lead(\/|$)/ },
  { key: "atlas", path: /^\/agon\/agents\/house\/atlas(\/|$)/ },
  { key: "vesper", path: /^\/agon\/agents\/house\/vesper(\/|$)/ },
  { key: "kestrel", path: /^\/agon\/agents\/house\/kestrel(\/|$)/ },
  { key: "drift", path: /^\/agon\/agents\/house\/drift(\/|$)/ },
  { key: "pitch", path: /^\/agon\/agents\/specialists\/pitch(\/|$)/ },
  { key: "scout", path: /^\/agon\/agents\/specialists\/scout(\/|$)/ },
  { key: "rules", path: /^\/agon\/agents\/specialists\/rules(\/|$)/ },
  { key: "watch", path: /^\/agon\/agents\/specialists\/watch(\/|$)/ },
  { key: "archive", path: /^\/agon\/agents\/research\/archive(\/|$)/ },
];
/// Any house forecaster, including one added later.
const HOUSE = /^\/agon\/agents\/house(\/|$)/;
/// Outside services about prediction markets, matched on their own words.
const OUTSIDE_WORDS = /polymarket|kalshi|prediction market/i;

const NOTHING_HIDDEN: Visibility = {
  polymarketHidden: false,
  hiddenCategories: new Set(),
  hidesEndpoint: () => false,
  hidesKey: () => false,
  hidesOutside: () => false,
};

function pathOf(endpoint: string): string | null {
  try {
    return new URL(endpoint).pathname;
  } catch {
    return endpoint.startsWith("/") ? endpoint.split("?")[0]! : null;
  }
}

export function visibilityFrom(env: NodeJS.ProcessEnv): Visibility {
  if (env.AGON_HIDE_POLYMARKET?.trim().toLowerCase() !== "on") return NOTHING_HIDDEN;
  const keys = new Set(POLYMARKET_AGENTS.map((a) => a.key));
  return {
    polymarketHidden: true,
    hiddenCategories: new Set<HireCategoryId>(["prediction"]),
    hidesEndpoint(endpoint) {
      const path = pathOf(endpoint);
      return path !== null && (HOUSE.test(path) || POLYMARKET_AGENTS.some((a) => a.path.test(path)));
    },
    hidesKey: (key) => keys.has(key),
    hidesOutside: (e) => OUTSIDE_WORDS.test(`${e.name} ${e.description}`),
  };
}

/// The refusal a hidden agent's own address gives to a new request, before any payment.
export const HIDDEN_AGENT_REFUSAL = {
  error: "not_for_sale",
  message: "This agent is not available on Agon right now. Earlier results and receipts stay in My work.",
} as const;

/// True for a listing that is hidden: by its call address when its service file was read,
/// and by its Agon key (null for an agent that is not Agon's) otherwise.
export function hidesListing(visibility: Visibility, manifestBody: unknown, key: string | null): boolean {
  if (!visibility.polymarketHidden) return false;
  const endpoint = (manifestBody as { invocation?: { endpoint?: unknown } } | null | undefined)?.invocation?.endpoint;
  if (typeof endpoint === "string" && visibility.hidesEndpoint(endpoint)) return true;
  return key !== null && visibility.hidesKey(key);
}
