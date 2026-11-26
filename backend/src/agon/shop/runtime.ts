/// Starts the shop on the server: routes at /agon/shop and the worker.
/// Off unless AGON_SHOP=on. Test money only (Arc Testnet).
///
/// Settings:
///   AGON_SHOP=on
///   AGON_SHOP_ESCROW_ADDRESS        AgonJobEscrowV2, redeployed from current source
///   AGON_SHOP_TREASURY_WALLET_ID    Circle wallet that sends starting test money
///   AGON_SHOP_AGON_WALLET_ID        Circle wallet that calls autoAccept (defaults to the treasury)
///   AGON_SHOP_TEST_SERVICE_WALLET_ID  seller wallet of the hidden test service
///   AGON_SHOP_SERVICES, AGON_SHOP_TEST_SERVICE, AGON_SHOP_GRANT_*  (see catalog.ts and grants.ts)

import type { MiddlewareHandler } from "hono";
import type pg from "pg";
import { createPublicClient, fallback, getAddress, http, parseAbi, type Address } from "viem";

import { createPlatformUsdcTransfer, executeContractCall, getTxState } from "../../chain/circleDev.ts";
import { createTestServiceRunner } from "../agents/studio/test-service.ts";
import { AGON_JOB_ESCROW_V2_READ_ABI } from "../execution/agon-job-escrow.ts";
import { PostgresDeliveryStore } from "../deliveries/store.ts";
import type { AgonNetwork } from "../network.ts";
import type { HireService } from "../payments/runtime.ts";
import { createEscrowDriver, type EscrowJobView, type EscrowReader, type TxEnd } from "./escrow.ts";
import { createGrants, grantCapsFrom } from "./grants.ts";
import { usdCentsToBaseUnits } from "./money.ts";
import { createNotifier } from "./notify.ts";
import { createRateKeeper, RATE_SOURCE_URL } from "./rates.ts";
import { createShopRoutes } from "./routes.ts";
import { createShopService, type SamplePayer } from "./service.ts";
import { PostgresShopStore } from "./store.ts";
import { createShopWorker } from "./worker.ts";
import { randomUUID } from "node:crypto";

export const SHOP_USDC = "0x3600000000000000000000000000000000000000" as const;
export const SHOP_REVIEW_HOURS = 72;
const TERMINAL = new Set(["COMPLETE", "FAILED", "CANCELLED", "DENIED"]);
const ESCROW_EXTRA_ABI = parseAbi([
  "function protocolFeeBps() view returns (uint16)",
  "function jobByReference(address, bytes32) view returns (uint256)",
]);

export function createChainReader(network: AgonNetwork, escrow: Address): EscrowReader {
  const client = createPublicClient({ transport: fallback(network.rpcHttp.map((url) => http(url))) });
  const at = (s: bigint) => (s === 0n ? null : new Date(Number(s) * 1000));
  return {
    protocolFeeBps: async () => Number(await client.readContract({ address: escrow, abi: ESCROW_EXTRA_ABI, functionName: "protocolFeeBps" })),
    jobByReference: (buyer, ref) => client.readContract({ address: escrow, abi: ESCROW_EXTRA_ABI, functionName: "jobByReference", args: [buyer, ref] }),
    getJob: async (jobId): Promise<EscrowJobView> => {
      const j = await client.readContract({ address: escrow, abi: AGON_JOB_ESCROW_V2_READ_ABI, functionName: "getJob", args: [jobId] });
      const zero = /^0x0+$/.test(j.deliverableHash);
      return { status: j.status, amount: j.amount, fee: j.fee, acceptanceDeadline: new Date(Number(j.acceptanceDeadline) * 1000), reviewDeadline: at(j.reviewDeadline), deliverableHash: zero ? null : j.deliverableHash };
    },
  };
}

/// Waits for a Circle transaction to end, up to two minutes; the worker picks up anything slower.
export async function waitTx(id: string, chain: "ARC-TESTNET" | "ARC" = "ARC-TESTNET"): Promise<TxEnd> {
  const until = Date.now() + 120_000;
  for (;;) {
    const s = await getTxState(id, chain).catch(() => null);
    if (s && TERMINAL.has(s.state)) return s.state as TxEnd;
    if (Date.now() > until) return "TIMEOUT";
    await new Promise((r) => setTimeout(r, 2_000));
  }
}

/// The sample is a pay per call hire through the existing path; the buyer's
/// tap on Pay is the approval, so the confirmation code is used at once.
export function hireSamplePayer(hire: Pick<HireService, "quoteHire" | "confirmHire">, balanceOf: (a: Address) => Promise<bigint | null>): SamplePayer {
  return async (a) => {
    const quote = await hire.quoteHire({
      ownerRef: a.ownerRef, providerUrl: a.callUrl, providerRef: a.listingRef, providerLabel: a.label, body: a.inputs,
      expect: { amount: usdCentsToBaseUnits(a.amountUsdCents), payTo: null }, balanceOf,
    });
    if (!quote.ok) return { refused: quote.code };
    if (quote.quote.step !== "confirm_code") return { refused: "over_limit" };
    const paid = await hire.confirmHire({ ownerRef: a.ownerRef, code: quote.quote.code });
    return paid.ok ? { jobId: paid.jobId } : { refused: paid.code };
  };
}

export function startShopRuntime(input: {
  pool: pg.Pool;
  env: NodeJS.ProcessEnv;
  siteUrl: string;
  network: AgonNetwork;
  hire: HireService;
  balanceOf: (a: Address) => Promise<bigint | null>;
  requireAuth: MiddlewareHandler<{ Variables: { address: string } }>;
  log?: (m: string) => void;
}) {
  const env = input.env;
  const log = input.log ?? ((m: string) => console.log(`[shop] ${m}`));
  if (env.AGON_SHOP !== "on") return null;
  if (input.network.circleChain !== "ARC-TESTNET") { log("off: the shop runs on test money only"); return null; }
  let escrow: Address;
  try {
    escrow = getAddress(env.AGON_SHOP_ESCROW_ADDRESS ?? "");
  } catch {
    log("off: AGON_SHOP_ESCROW_ADDRESS is not set to an address");
    return null;
  }
  const treasury = env.AGON_SHOP_TREASURY_WALLET_ID?.trim() || null;
  const agonWallet = env.AGON_SHOP_AGON_WALLET_ID?.trim() || treasury;
  if (!agonWallet) { log("off: no Agon wallet for automatic acceptance (AGON_SHOP_AGON_WALLET_ID or AGON_SHOP_TREASURY_WALLET_ID)"); return null; }

  const now = () => new Date();
  const store = new PostgresShopStore(input.pool);
  const deliveries = new PostgresDeliveryStore(input.pool);
  const notify = createNotifier({ queue: deliveries, siteUrl: input.siteUrl, now });
  const driver = createEscrowDriver({
    escrow, usdc: SHOP_USDC, reviewHours: SHOP_REVIEW_HOURS,
    call: (c) => executeContractCall({ walletId: c.walletId, contractAddress: c.contractAddress, abiFunctionSignature: c.abiFunctionSignature, abiParameters: c.abiParameters, idempotencyKey: c.idempotencyKey, refId: c.refId }),
    wait: (id) => waitTx(id),
    reader: createChainReader(input.network, escrow),
  });
  const shop = createShopService({ store, env, driver, paySample: hireSamplePayer(input.hire, input.balanceOf), now, newId: () => `ord_${randomUUID().replaceAll("-", "").slice(0, 20)}`, reviewHours: SHOP_REVIEW_HOURS });
  const grants = createGrants({
    store, caps: grantCapsFrom(env), now,
    transfer: treasury ? (to, amount, key) => createPlatformUsdcTransfer({ walletId: treasury, destinationAddress: to, amountBaseUnits: amount, idempotencyKey: key, refId: `agon-shop-grant`, blockchain: "ARC-TESTNET" }) : null,
  });
  const rates = createRateKeeper({ store, fetch, now, sourceUrl: RATE_SOURCE_URL });
  const testWallet = env.AGON_SHOP_TEST_SERVICE_WALLET_ID?.trim() || null;
  const runners = testWallet ? { "test-service": createTestServiceRunner({ store, driver, serviceWalletId: testWallet, notify, now }) } : {};
  const worker = createShopWorker({ store, driver, now, agonWalletId: agonWallet, notify, runners, log });

  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void (async () => {
      await rates.refresh().catch((e) => log(`rates: ${(e as Error).message}`));
      await worker.tick().catch((e) => log(`worker: ${(e as Error).message}`));
    })().finally(() => { running = false; });
  }, 60_000);
  timer.unref();
  void rates.refresh().catch(() => {});

  const routes = createShopRoutes({
    shop, store, env, rates, notify, grants, now,
    ensureWallet: async (ownerRef) => { const w = await input.hire.wallets.ensure(ownerRef); return { walletId: w.walletId, address: w.address }; },
    balanceOf: input.balanceOf,
    emailOf: (operator) => deliveries.accountEmailOf(operator),
    requireAuth: input.requireAuth,
  });
  log(`on: escrow ${escrow}, ${treasury ? "test money on" : "no test money (no treasury)"}, ${testWallet ? "test service on" : "no test service"}`);
  return { routes, stop: () => clearInterval(timer) };
}
