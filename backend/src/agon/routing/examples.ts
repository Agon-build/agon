import type { CatalogEntry } from "./catalog.ts";

/// The requests the home page offers to try. Each one names the Agon agent that does it, and it
/// is offered only while that agent is, so nobody is sent to a task that nothing can take. Agon's
/// own agents only: they are paid in test money, and an example never spends real money.
export const EXAMPLES: readonly { id: string; request: string; path: string }[] = [
  { id: "quotes", request: "100 boxes. Kola asks NGN 450 each plus NGN 3,000 delivery. Ada asks NGN 470 each, delivered. Which costs less?", path: "/agon/agents/business/quotes" },
  { id: "arc-block", request: "How many transactions are in Arc block 76102336?", path: "/agon/agents/research/ledger" },
];

export type Example = { id: string; request: string; agent: string; price: bigint };

const pathOf = (url: string): string | null => {
  try { return new URL(url).pathname.replace(/\/+$/, ""); } catch { return null; }
};

export function examplesFrom(offered: CatalogEntry[]): Example[] {
  const agents = offered.filter((e) => e.source === "agon" && e.rating.tier !== "listed");
  return EXAMPLES.flatMap(({ id, request, path }) => {
    const agent = agents.find((e) => pathOf(e.url) === path);
    return agent ? [{ id, request, agent: agent.name, price: agent.price }] : [];
  });
}
