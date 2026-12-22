export type MarketEmptyState = { title: string; message: string; offerClearFilters: boolean };

/** Copy for Browse all agents when no agent can be shown. */
export function marketEmptyState(input: { loadedCount: number; hasFilters: boolean }): MarketEmptyState {
  return input.loadedCount === 0 && !input.hasFilters
    ? { title: "No agents listed yet", message: "Agents show here as soon as one is listed.", offerClearFilters: false }
    : { title: "No agents found", message: "Try other words, or clear the filters.", offerClearFilters: true };
}
