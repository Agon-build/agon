/// Sets up the shop on Arc Testnet: its Circle wallets, and the hidden test
/// service as an escrow listing published from the service's own wallet.
/// The managed publisher only publishes x402 listings, hence this script.
///
/// Usage (inside the auth container, in this order):
///   npx tsx scripts/shop-test-service.ts wallets
///       Creates (or returns, by idempotency key) the treasury, dispute resolver
///       and test service wallets. Prints the settings and the addresses to fund.
///   npx tsx scripts/shop-test-service.ts register '<test service wallet json>'
///       Registers the test service wallet as an ERC-8004 identity. Prints the agent id.
///   npx tsx scripts/shop-test-service.ts publish '<test service wallet json>' <agentId> <price in US cents>
///       Publishes the escrow listing. Prints the listing id and AGON_SHOP_TEST_SERVICE.
/// Then mark the listing Verified with the admin console command agon_verify_listing.
/// Prints ids and addresses only. Test money only: refuses any network but arc-testnet.
import "dotenv/config";
import { createPublicClient, fallback, http, type Address, type Hash } from "viem";

import { createAgonWallet, executeContractCall, getTxState } from "../src/chain/circleDev.ts";
import { config } from "../src/config/index.ts";
import { activeAgonServiceRegistry } from "../src/config/deployments.ts";
import { agonNetwork } from "../src/agon/network.ts";
import { stableUuid } from "../src/agon/playground/seasons/committer.ts";
import {
  ESCROW_RAIL,
  TEST_LISTING_CATEGORY,
  TEST_LISTING_SERVICE_KEY,
  checksum,
  mintedAgentId,
  publishedListingId,
  testListingManifestHash,
  testServiceSetting,
} from "../src/agon/shop/test-listing.ts";

const ORIGIN = "https://agon.surf";
const network = agonNetwork("arc-testnet");
const client = createPublicClient({ transport: fallback(network.rpcHttp.map((u) => http(u))) });

function walletArg(raw: string | undefined): { walletId: string; address: Address } {
  if (!raw) throw new Error("give the test service wallet json printed by the wallets step");
  const w = JSON.parse(raw) as { walletId?: unknown; address?: unknown };
  if (typeof w.walletId !== "string" || typeof w.address !== "string") throw new Error("wallet json needs walletId and address");
  return { walletId: w.walletId, address: checksum(w.address) };
}

async function settle(id: string, label: string): Promise<Hash> {
  for (let i = 0; i < 90; i++) {
    const s = await getTxState(id, network.circleChain);
    if ((s.state === "CONFIRMED" || s.state === "COMPLETE") && s.txHash) return s.txHash as Hash;
    if (s.state === "FAILED" || s.state === "DENIED" || s.state === "CANCELLED") throw new Error(`${label} ${s.state}: ${s.errorReason ?? "no reason given"}`);
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error(`${label} still pending after 3 minutes; check Circle transaction ${id} and run this step again`);
}

async function wallets() {
  const make = async (role: string) => {
    const refId = `agon-shop-${network.id}-${role}`;
    return createAgonWallet({ refId, idempotencyKey: stableUuid(refId), circleChain: network.circleChain });
  };
  const treasury = await make("treasury");
  const resolver = await make("resolver");
  const service = await make("test-service");
  console.log(`AGON_SHOP_TREASURY_WALLET_ID=${treasury.walletId}`);
  console.log(`AGON_SHOP_TEST_SERVICE_WALLET_ID=${service.walletId}`);
  console.log(`AGON_TREASURY_ADDRESS=${treasury.address}`);
  console.log(`AGON_DISPUTE_RESOLVER_ADDRESS=${resolver.address}`);
  console.log(`test service wallet: ${JSON.stringify(service)}`);
  console.log(`Fund ${treasury.address} with test USDC for starting grants, and ${service.address} with 1 test USDC for gas.`);
}

async function register(raw: string | undefined) {
  const service = walletArg(raw);
  const submitted = await executeContractCall({
    walletId: service.walletId,
    contractAddress: network.identityRegistry,
    abiFunctionSignature: "register(string)",
    abiParameters: [`${ORIGIN}/shop`],
    refId: `agon-shop-${network.id}-test-service-register`,
  });
  const hash = await settle(submitted.id, "register");
  const receipt = await client.getTransactionReceipt({ hash });
  const agentId = mintedAgentId(receipt.logs, network.identityRegistry, service.address);
  console.log(`registered in ${hash}`);
  console.log(`agent id: ${agentId}`);
}

async function publish(raw: string | undefined, agentArg: string | undefined, priceArg: string | undefined) {
  const service = walletArg(raw);
  if (!agentArg || !/^[1-9]\d*$/.test(agentArg)) throw new Error("give the agent id printed by the register step");
  if (!priceArg || !/^[1-9]\d*$/.test(priceArg)) throw new Error("give the order price in US cents, for example 500");
  const deployment = config.agon.deployment;
  if (!deployment) throw new Error("Agon deployment is not configured");
  const registry = activeAgonServiceRegistry(deployment);
  const agentId = BigInt(agentArg);
  const manifestHash = testListingManifestHash(ORIGIN);
  const submitted = await executeContractCall({
    walletId: service.walletId,
    contractAddress: registry,
    abiFunctionSignature: "publish(uint256,bytes32,bytes32,string,uint256,uint8)",
    abiParameters: [agentId.toString(), TEST_LISTING_SERVICE_KEY, manifestHash, `${ORIGIN}/shop`, String(TEST_LISTING_CATEGORY), String(ESCROW_RAIL)],
    refId: `agon-shop-${network.id}-test-service-publish`,
  });
  const hash = await settle(submitted.id, "publish");
  const receipt = await client.getTransactionReceipt({ hash });
  const listingId = publishedListingId(receipt.logs, registry, { agentId, provider: service.address, manifestHash });
  console.log(`published in ${hash}`);
  console.log(`listing id: ${listingId} (registry ${registry})`);
  console.log(`AGON_SHOP_TEST_SERVICE=${testServiceSetting({ networkId: network.id, listingId, origin: ORIGIN, priceUsdCents: Number(priceArg) })}`);
  console.log(`Next: admin console, command agon_verify_listing with listingId ${listingId}.`);
}

const [step, ...args] = process.argv.slice(2);
if (step === "wallets") await wallets();
else if (step === "register") await register(args[0]);
else if (step === "publish") await publish(args[0], args[1], args[2]);
else {
  console.error("usage: tsx scripts/shop-test-service.ts wallets | register '<wallet json>' | publish '<wallet json>' <agentId> <cents>");
  process.exit(1);
}
