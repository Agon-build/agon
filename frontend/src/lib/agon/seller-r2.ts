import type { AgonListing, AgonListingPage } from "./types.ts";

/// A seller's public page (/operators/:address). No frame draws it.

export const isWalletAddress = (v: string) => /^0x[0-9a-fA-F]{40}$/.test(v);

type Names = { identityMode?: string; xHandle?: string | null; discordUsername?: string | null };
/// The name a seller chose to show. A seller who shows only a wallet, or a name
/// this page is not given, stays unnamed.
export function sellerName(p: Names | null): string | null {
  const x = p?.xHandle ? `@${p.xHandle}` : null, discord = p?.discordUsername || null;
  if (p?.identityMode === "x") return x;
  if (p?.identityMode === "discord") return discord;
  return p?.identityMode === "auto" ? x ?? discord : null;
}

/// This seller's listings a buyer may see: not removed, and not held back.
export function sellerListings(items: readonly AgonListing[], address: string): AgonListing[] {
  const who = address.toLowerCase();
  return items.filter((l) => l.providerSnapshot.toLowerCase() === who && l.status !== "Delisted" && !l.risk.quarantineReason);
}

/// Reads the whole catalog: it cannot be asked for one seller. A page that fails,
/// or a list that does not end, fails the read, so a short list is never shown as complete.
export async function readCatalog(page: (cursor: string | null) => Promise<AgonListingPage>, most = 50): Promise<AgonListing[]> {
  const out: AgonListing[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < most; i++) {
    const p: AgonListingPage = await page(cursor);
    out.push(...p.items);
    if (!p.nextCursor) return out;
    cursor = p.nextCursor;
  }
  throw new Error("The agent list is too long to read.");
}
