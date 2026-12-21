/// The shop's hidden test service as an escrow listing on Arc: the fixed values
/// it is published with, and the reads that turn its transaction receipts into
/// the agent id, the listing id and the AGON_SHOP_TEST_SERVICE setting.
/// Used by scripts/shop-test-service.ts. The managed publisher only publishes
/// x402 listings, so this listing is published from the service wallet directly.

import { decodeEventLog, getAddress, keccak256, parseAbi, toHex, type Address, type Hash, type Log } from "viem";

import { agonServiceRegistryAbi } from "../write/abi.ts";

/// PaymentRail.Escrow in AgonServiceRegistryV2.
export const ESCROW_RAIL = 1;
/// Execution (see directory.ts CATEGORY_NAMES).
export const TEST_LISTING_CATEGORY = 5;
export const TEST_LISTING_SERVICE_KEY: Hash = keccak256(toHex("agon-shop-test-service"));

/// The service file the listing points at. Escrow jobs never fetch it; its hash
/// pins what was published.
export function testListingManifest(origin: string) {
  return {
    name: "Agon shop test service",
    description: "Agon's own test listing for shop orders on test money. Not for hire.",
    pay: "escrow",
    result: "A fixed test result.",
    url: `${origin}/shop`,
  };
}

export function testListingManifestHash(origin: string): Hash {
  return keccak256(toHex(JSON.stringify(testListingManifest(origin))));
}

const identityAbi = parseAbi(["event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"]);
const ZERO = "0x0000000000000000000000000000000000000000";
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

type ReceiptLog = Pick<Log, "address" | "data" | "topics">;

/// The agent id minted to `owner` by one register() call; exactly one mint is required.
export function mintedAgentId(logs: readonly ReceiptLog[], identityRegistry: Address, owner: Address): bigint {
  const ids = logs.filter((l) => same(l.address, identityRegistry)).flatMap((l) => {
    try {
      const e = decodeEventLog({ abi: identityAbi, data: l.data, topics: l.topics as [Hash, ...Hash[]], strict: true });
      return e.eventName === "Transfer" && same(e.args.from, ZERO) && same(e.args.to, owner) ? [e.args.tokenId] : [];
    } catch {
      return [];
    }
  });
  if (ids.length !== 1) throw new Error(`expected one identity mint to ${owner}, found ${ids.length}`);
  return ids[0]!;
}

/// The listing id from one publish() call, checked against what was sent.
export function publishedListingId(
  logs: readonly ReceiptLog[],
  registry: Address,
  expect: { agentId: bigint; provider: Address; manifestHash: Hash },
): bigint {
  const found = logs.filter((l) => same(l.address, registry)).flatMap((l) => {
    try {
      const e = decodeEventLog({ abi: agonServiceRegistryAbi, data: l.data, topics: l.topics as [Hash, ...Hash[]], strict: true });
      if (e.eventName !== "ListingPublished") return [];
      const a = e.args as { listingId: bigint; agentId: bigint; manifestHash: Hash; paymentRail: number; providerSnapshot: Address };
      return a.agentId === expect.agentId && same(a.providerSnapshot, expect.provider) && same(a.manifestHash, expect.manifestHash) && a.paymentRail === ESCROW_RAIL
        ? [a.listingId]
        : [];
    } catch {
      return [];
    }
  });
  if (found.length !== 1) throw new Error(`expected one escrow listing published by ${expect.provider}, found ${found.length}`);
  return found[0]!;
}

/// The AGON_SHOP_TEST_SERVICE value for this listing.
export function testServiceSetting(input: { networkId: string; listingId: bigint; origin: string; priceUsdCents: number }): string {
  if (!Number.isInteger(input.priceUsdCents) || input.priceUsdCents <= 0) throw new Error("price must be a positive number of cents");
  return JSON.stringify({
    listingRef: `agon:${input.networkId}:${input.listingId}`,
    callUrl: `${input.origin}/shop`,
    priceUsdCents: input.priceUsdCents,
    samplePriceUsdCents: null,
    pay: "escrow",
  });
}

export function checksum(value: string): Address {
  return getAddress(value);
}
