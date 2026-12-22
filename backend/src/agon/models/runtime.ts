/// Starts model replies: routes at /agon/models and the worker. Test money only.
/// Off unless AGON_MODELS=on, and a bad setting turns it off without stopping
/// the server. The worker still finishes open requests while it is off.
///
/// Settings:
///   AGON_MODELS=on
///   AGON_MODELS_WALLET      Arc Testnet address that receives the charges
///   AGON_MODELS_FEE         Agon's fee for each reply, in USDC base units (default 5000, 0.005 USDC)
///   AGON_MODELS_DAILY_USD   the most Agon pays Anthropic in a UTC day (default 2)
///   AGON_MODELS_TESTERS     account addresses that may buy, comma separated; unset means everyone
/// Anthropic sign-in is the server's workload identity (ANTHROPIC_FEDERATION_RULE_ID and the rest).

import type { Hono, MiddlewareHandler } from "hono";
import type pg from "pg";
import { createPublicClient, fallback, getAddress, http, isAddress, type Address, type Hex } from "viem";

import type { AnthropicAuth } from "../../runners/llm/anthropic-pass.ts";
import type { AgonNetwork } from "../network.ts";
import type { HireService } from "../payments/runtime.ts";
import type { PaymentsStore } from "../payments/types.ts";
import { operatorOwnerRef } from "../stage/settings.ts";
import { createAnthropicProvider, type ModelProvider } from "./provider.ts";
import { createModelRoutes } from "./routes.ts";
import { createModelService, type ModelsSettings } from "./service.ts";
import { PostgresModelStore } from "./store.ts";
import { createUsagePayments } from "./usage-payment.ts";
import { runModelWorker, WORKER_EVERY_MS } from "./worker.ts";

const DEFAULT_FEE = 5_000n;
const MAX_FEE = 100_000n; // 0.10 USDC; anything above is a mistyped setting
const DEFAULT_DAILY = 2_000_000n;
const testKey = (key: string | undefined): key is string => Boolean(key?.startsWith("TEST_API_KEY:"));

export function modelsSettingsFrom(
  env: Record<string, string | undefined>,
  i: { network: AgonNetwork; circleKey: string | undefined; auth: AnthropicAuth; paymentsOff: boolean },
): ModelsSettings {
  const get = (name: string) => env[name]?.trim() || null;
  const problems: string[] = [];
  const wallet = get("AGON_MODELS_WALLET");
  const payTo = wallet && isAddress(wallet, { strict: false }) ? getAddress(wallet) : null;
  const feeText = get("AGON_MODELS_FEE");
  const fee = feeText === null ? DEFAULT_FEE : /^\d{1,9}$/.test(feeText) ? BigInt(feeText) : null;
  const dailyText = get("AGON_MODELS_DAILY_USD");
  const daily = dailyText === null ? DEFAULT_DAILY : /^\d{1,4}(\.\d{1,2})?$/.test(dailyText) ? BigInt(Math.round(Number(dailyText) * 100)) * 10_000n : null;
  const testers = get("AGON_MODELS_TESTERS")?.split(",").map((t) => t.trim()).filter(Boolean) ?? null;

  if (env.AGON_MODELS?.trim() !== "on") problems.push("AGON_MODELS is not on");
  if (i.network.id !== "arc-testnet") problems.push("model replies run on Arc Testnet only");
  if (!testKey(i.circleKey)) problems.push("CIRCLE_API_KEY is not a test key");
  if (i.auth?.kind !== "pass") problems.push("the Anthropic workload identity is not set");
  if (i.paymentsOff) problems.push("AGON_PAYMENTS_OFF covers agent wallets");
  if (!payTo) problems.push("AGON_MODELS_WALLET is not an address");
  if (fee === null || fee > MAX_FEE) problems.push("AGON_MODELS_FEE is not a whole number of base units up to 100000");
  if (daily === null) problems.push("AGON_MODELS_DAILY_USD is not an amount");
  if (testers && (testers.length === 0 || testers.some((t) => !isAddress(t, { strict: false })))) problems.push("AGON_MODELS_TESTERS is not a list of addresses");
  return {
    accepting: problems.length === 0, reason: problems.length ? problems.join("; ") : null,
    payTo, fee: fee ?? DEFAULT_FEE, dailyProviderCost: daily ?? 0n, testers: testers && new Set(testers.map(operatorOwnerRef)),
  };
}

const noProvider: ModelProvider = {
  count: async () => { throw new Error("no provider"); },
  run: async () => ({ kind: "error", billed: "no", detail: "no provider" }),
};

export function startModelsRuntime(i: {
  pool: pg.Pool;
  env: Record<string, string | undefined>;
  network: AgonNetwork;
  circleKey: string | undefined;
  auth: AnthropicAuth;
  paymentsOff: boolean;
  payments: PaymentsStore;
  hire: Pick<HireService, "wallets">;
  /** Signs typed data with a Circle wallet on Arc Testnet. */
  signJson: (walletId: string, json: string) => Promise<Hex>;
  terms: { isAccepted(ownerRef: string): Promise<boolean> };
  balanceOf: (a: Address) => Promise<bigint | null>;
  newWalletAllowed: () => boolean;
  requireAuth: MiddlewareHandler<{ Variables: { address: string } }>;
  log?: (m: string) => void;
}): { routes: Hono; accepting: boolean } {
  const log = i.log ?? ((m: string) => console.log(`[models] ${m}`));
  const now = () => new Date();
  const settings = modelsSettingsFrom(i.env, i);
  const store = new PostgresModelStore(i.pool);
  const chain = createPublicClient({ transport: fallback(i.network.rpcHttp.map((url) => http(url))) });
  const service = createModelService({
    store, payments: i.payments, settings, network: i.network, now, log,
    usage: createUsagePayments({ network: i.network, apiKey: i.circleKey ?? "", signJson: i.signJson, readContract: (args) => chain.readContract(args), now }),
    provider: i.auth?.kind === "pass" ? createAnthropicProvider({ pass: i.auth.settings, region: i.auth.region }) : noProvider,
    ensureWallet: i.hire.wallets.ensure, balanceOf: i.balanceOf, termsAccepted: (ownerRef) => i.terms.isAccepted(ownerRef), newWalletAllowed: i.newWalletAllowed,
    defer: (work) => { setImmediate(() => void work()); },
  });

  if (i.network.id === "arc-testnet" && testKey(i.circleKey)) {
    let busy = false;
    setInterval(() => {
      if (busy) return;
      busy = true;
      runModelWorker({ store, service, now, log }).catch((e) => log(`worker failed: ${(e as Error).message}`)).finally(() => { busy = false; });
    }, WORKER_EVERY_MS).unref();
  }
  log(settings.accepting
    ? `on: ${settings.fee} base units a reply, ${settings.dailyProviderCost} a day to the provider, ${settings.testers ? `${settings.testers.size} testers` : "everyone"}`
    : `off: ${settings.reason}`);
  return { routes: createModelRoutes({ service, settings, network: i.network, requireAuth: i.requireAuth, now }) as unknown as Hono, accepting: settings.accepting };
}
