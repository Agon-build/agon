type PlaygroundListing = { id: string; version: string; category: string };

/**
 * The note shown above the sample test's agent picker. It may only say a live
 * agent can be picked when a listing in the current market matches a configured
 * provider scope; a scope left over from an older registry does not count.
 */
export function liveProviderMessage(input: {
  category: string;
  analysisCategoryId: string | null;
  providerScopes: readonly string[];
  listings: readonly PlaygroundListing[];
}): string | null {
  const connected = input.listings.filter((listing) =>
    listing.category === input.analysisCategoryId
    && input.providerScopes.includes(`${listing.id}@${listing.version}`.toLowerCase()));
  if (input.category !== "analysis") return connected.length > 0 ? "Runs Agon's sample agent. Pick others in Analysis." : "Runs Agon's sample agent.";
  return connected.length === 0 ? "No listed agent here yet. Runs Agon's sample agent." : null;
}
