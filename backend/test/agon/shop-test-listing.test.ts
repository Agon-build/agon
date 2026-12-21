import assert from "node:assert/strict";
import test from "node:test";

import { encodeAbiParameters, encodeEventTopics, parseAbi, type Address, type Hash } from "viem";

import { shopServiceFor } from "../../src/agon/shop/catalog.ts";
import {
  ESCROW_RAIL,
  TEST_LISTING_SERVICE_KEY,
  mintedAgentId,
  publishedListingId,
  testListingManifestHash,
  testServiceSetting,
} from "../../src/agon/shop/test-listing.ts";
import { agonServiceRegistryAbi } from "../../src/agon/write/abi.ts";

const IDENTITY: Address = "0x8004A818BFB912233c491871b3d84c89A494BD9e";
const REGISTRY: Address = "0xf017290A267A3CEb693544882464a188D9e4a516";
const SERVICE: Address = "0x1111111111111111111111111111111111111111";
const OTHER: Address = "0x2222222222222222222222222222222222222222";
const ZERO: Address = "0x0000000000000000000000000000000000000000";
const transferAbi = parseAbi(["event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"]);

function mint(to: Address, id: bigint, from: Address = ZERO, address: Address = IDENTITY) {
  return { address, data: "0x" as Hash, topics: encodeEventTopics({ abi: transferAbi, eventName: "Transfer", args: { from, to, tokenId: id } }) as [Hash, ...Hash[]] };
}

function listed(o: { listingId: bigint; agentId: bigint; provider: Address; manifestHash: Hash; rail?: number; address?: Address }) {
  const topics = encodeEventTopics({
    abi: agonServiceRegistryAbi,
    eventName: "ListingPublished",
    args: { listingId: o.listingId, agentId: o.agentId, serviceKey: TEST_LISTING_SERVICE_KEY },
  }) as [Hash, ...Hash[]];
  const data = encodeAbiParameters(
    [
      { type: "bytes32" }, { type: "string" }, { type: "uint256" }, { type: "uint8" }, { type: "uint256" },
      { type: "address" }, { type: "uint8" }, { type: "uint8" },
    ],
    [o.manifestHash, "https://agon.surf/shop", 5n, o.rail ?? ESCROW_RAIL, 1n, o.provider, 0, 0],
  );
  return { address: o.address ?? REGISTRY, data, topics };
}

const HASH = testListingManifestHash("https://agon.surf");

test("the agent id is the one identity minted to the service wallet", () => {
  assert.equal(mintedAgentId([mint(OTHER, 7n), mint(SERVICE, 42n)], IDENTITY, SERVICE), 42n);
});

test("no mint, two mints, a mint from another contract or a plain transfer are refused", () => {
  assert.throws(() => mintedAgentId([], IDENTITY, SERVICE), /found 0/);
  assert.throws(() => mintedAgentId([mint(SERVICE, 1n), mint(SERVICE, 2n)], IDENTITY, SERVICE), /found 2/);
  assert.throws(() => mintedAgentId([mint(SERVICE, 1n, ZERO, REGISTRY)], IDENTITY, SERVICE), /found 0/);
  assert.throws(() => mintedAgentId([mint(SERVICE, 1n, OTHER)], IDENTITY, SERVICE), /found 0/);
});

test("the listing id is read only from an escrow listing that matches what was sent", () => {
  const expect = { agentId: 42n, provider: SERVICE, manifestHash: HASH };
  assert.equal(publishedListingId([listed({ listingId: 9n, agentId: 42n, provider: SERVICE, manifestHash: HASH })], REGISTRY, expect), 9n);
  assert.throws(() => publishedListingId([listed({ listingId: 9n, agentId: 42n, provider: SERVICE, manifestHash: HASH, rail: 0 })], REGISTRY, expect), /found 0/);
  assert.throws(() => publishedListingId([listed({ listingId: 9n, agentId: 43n, provider: SERVICE, manifestHash: HASH })], REGISTRY, expect), /found 0/);
  assert.throws(() => publishedListingId([listed({ listingId: 9n, agentId: 42n, provider: OTHER, manifestHash: HASH })], REGISTRY, expect), /found 0/);
  assert.throws(() => publishedListingId([listed({ listingId: 9n, agentId: 42n, provider: SERVICE, manifestHash: HASH, address: IDENTITY })], REGISTRY, expect), /found 0/);
});

test("the printed setting is accepted by the shop as the escrow test service", () => {
  const raw = testServiceSetting({ networkId: "arc-testnet", listingId: 9n, origin: "https://agon.surf", priceUsdCents: 500 });
  const service = shopServiceFor("test-service", { AGON_SHOP_TEST_SERVICE: raw });
  assert.ok(service);
  assert.equal(service.pay, "escrow");
  assert.equal(service.listingRef, "agon:arc-testnet:9");
  assert.equal(service.priceUsdCents, 500);
  assert.equal(service.orderable, true);
  assert.throws(() => testServiceSetting({ networkId: "arc-testnet", listingId: 9n, origin: "https://agon.surf", priceUsdCents: 0 }), /positive/);
});

test("the manifest hash is fixed for a given origin", () => {
  assert.equal(testListingManifestHash("https://agon.surf"), HASH);
  assert.notEqual(testListingManifestHash("https://example.com"), HASH);
});
